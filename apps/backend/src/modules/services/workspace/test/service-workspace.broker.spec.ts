import { testMatch } from '@/common/test/matchers';
import { asyncFixture } from '@/common/test/async-fixture';
import { ServiceWorkspaceBroker } from '../service-workspace.broker';
import {
  encryptServiceEnvironment,
  decryptServiceEnvironment,
} from '../../configuration/service-environment.crypto';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NodesService } from '@/modules/nodes/nodes.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

describe('Service workspace ownership and delivery', () => {
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  const tx = {
    user: { findFirst: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    job: { count: jest.fn() },
    adminAuditLog: { create: jest.fn() },
    serviceWorkspaceOperation: {
      count: jest.fn(),
      create: jest.fn<
        Promise<unknown>,
        [{ data: { requestEncrypted: string } }]
      >(),
      findUnique: jest.fn(),
      updateMany: jest.fn<
        Promise<unknown>,
        [{ data: { resultEncrypted?: string | null; resultHash?: string } }]
      >(),
      deleteMany: jest.fn(),
    },
  };
  const db = {
    ...tx,
    $transaction: (run: (value: typeof tx) => unknown) => run(tx),
  };
  const nodes = { authenticateNode: jest.fn() };
  const agent = {
    getNodeSessionId: jest.fn(),
    getNodeCapabilities: jest.fn(),
    isCurrentNodeSession: jest.fn(),
    sendWorkspaceRequest: jest.fn(),
  };
  const broker = new ServiceWorkspaceBroker(
    db as unknown as PrismaService,
    nodes as unknown as NodesService,
    agent as unknown as AgentWebSocketLifecycle,
  );
  const row = () => ({
    id: '12345678-1234-1234-1234-123456789abc',
    serviceId: 'service-1',
    actorId: 7,
    administrative: false,
    nodeId: 'node-1',
    sessionId: 'session-1',
    operation: 'files.read',
    status: 'SENT',
    expiresAt: new Date(Date.now() + 60000),
    service: { nodeId: 'node-1', userId: 7 },
    requestEncrypted: encryptServiceEnvironment('workspace:service-1', {
      payload: '{"path":"/.env"}',
    }),
  });
  beforeAll(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
  });
  afterAll(() => {
    if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
  });
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([]);
    tx.user.findFirst.mockResolvedValue({ id: 7 });
    tx.serviceMember.findUnique.mockResolvedValue(null);
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      nodeId: 'node-1',
      installStatus: 'INSTALLED',
    });
    tx.job.count.mockResolvedValue(0);
    tx.serviceWorkspaceOperation.count.mockResolvedValue(0);
    tx.serviceWorkspaceOperation.deleteMany.mockResolvedValue({ count: 0 });
    tx.serviceWorkspaceOperation.updateMany.mockResolvedValue({ count: 1 });
    tx.serviceWorkspaceOperation.create.mockImplementation(
      asyncFixture(({ data }: { data: object }) => data),
    );
    nodes.authenticateNode.mockResolvedValue(true);
    agent.isCurrentNodeSession.mockReturnValue(true);
    agent.getNodeSessionId.mockReturnValue('session-1');
    agent.getNodeCapabilities.mockReturnValue(['service.workspace.v1']);
    agent.sendWorkspaceRequest.mockReturnValue(false);
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue(row());
  });
  it('rejects foreign owners before preparing or sending any operation', async () => {
    await expect(
      broker.execute(99, 'service-1', 'files.read', { path: '/.env' }),
    ).rejects.toThrow('not found');
    expect(tx.serviceWorkspaceOperation.create).not.toHaveBeenCalled();
    expect(agent.sendWorkspaceRequest).not.toHaveBeenCalled();
  });
  it('requires the new file capability before sending copies or recursive reads', async () => {
    await expect(
      broker.execute(7, 'service-1', 'files.copy', {
        path: '/app.js',
        target: '/copy.js',
        expectedRevision: '1:1',
      }),
    ).rejects.toThrow('AGENT_FILE_OPERATIONS_UNAVAILABLE');
    await expect(
      broker.execute(7, 'service-1', 'files.tree', { path: '/' }),
    ).rejects.toThrow('AGENT_FILE_OPERATIONS_UNAVAILABLE');
    expect(agent.sendWorkspaceRequest).not.toHaveBeenCalled();
  });
  it('rejects unsafe paths before touching service data', async () => {
    await expect(
      broker.execute(7, 'service-1', 'files.write', {
        path: '/../secret',
        contentBase64: 'eA==',
      }),
    ).rejects.toThrow('path');
    expect(tx.service.findUnique).not.toHaveBeenCalled();
  });
  it.each(['backup.create', 'backup.check', 'backup.prune'])(
    'requires backup storage support before dispatching %s',
    async (operation) => {
      await expect(
        broker.execute(
          7,
          'service-1',
          operation,
          operation === 'backup.create' ? { backupProvider: 'restic' } : {},
        ),
      ).rejects.toThrow('BACKUP_ENGINE_UNAVAILABLE');
      expect(tx.serviceWorkspaceOperation.create).not.toHaveBeenCalled();
      expect(agent.sendWorkspaceRequest).not.toHaveBeenCalled();
    },
  );
  it('journals file contents only as authenticated ciphertext and does not retry a failed dispatch', async () => {
    await expect(
      broker.execute(7, 'service-1', 'files.write', {
        path: '/.env',
        expectedHash: '',
        contentBase64: Buffer.from('TOKEN=secret').toString('base64'),
      }),
    ).rejects.toThrow('AGENT_WORKSPACE_UNAVAILABLE');
    const stored = tx.serviceWorkspaceOperation.create.mock.calls[0][0].data;
    expect(JSON.stringify(stored)).not.toContain('TOKEN=secret');
    expect(
      (
        JSON.parse(
          decryptServiceEnvironment(
            'workspace:service-1',
            stored.requestEncrypted,
          ).payload,
        ) as { path: string }
      ).path,
    ).toBe('/.env');
    expect(agent.sendWorkspaceRequest).toHaveBeenCalledTimes(1);
  });
  it('claims an authenticated request exactly once and refuses reassigned service data', async () => {
    const result = await broker.deliver(
      'node-1',
      'test-token',
      'session-1',
      row().id,
    );
    expect(result.args).toEqual({ path: '/.env' });
    tx.serviceWorkspaceOperation.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      broker.deliver('node-1', 'test-token', 'session-1', row().id),
    ).rejects.toThrow('already claimed');
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...row(),
      service: { nodeId: 'node-2', userId: 7 },
    });
    await expect(
      broker.deliver('node-1', 'test-token', 'session-1', row().id),
    ).rejects.toThrow();
  });
  it('refuses old sessions and ownership transfers before delivering private files', async () => {
    agent.isCurrentNodeSession.mockReturnValue(false);
    await expect(
      broker.deliver('node-1', 'test-token', 'session-1', row().id),
    ).rejects.toThrow();
    agent.isCurrentNodeSession.mockReturnValue(true);
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...row(),
      service: { nodeId: 'node-1', userId: 8 },
    });
    await expect(
      broker.deliver('node-1', 'test-token', 'session-1', row().id),
    ).rejects.toThrow();
  });
  it('turns interrupted operations into UNKNOWN without replaying them', async () => {
    await broker.onModuleInit();
    expect(tx.serviceWorkspaceOperation.updateMany).toHaveBeenCalledWith({
      where: { status: { in: ['PREPARED', 'SENT', 'EXECUTING'] } },
      data: { status: 'UNKNOWN', finishedAt: testMatch.any(Date) },
    });
    expect(agent.sendWorkspaceRequest).not.toHaveBeenCalled();
  });
  it('does not persist private read results and accepts only identical result retries', async () => {
    const executing = { ...row(), status: 'EXECUTING' };
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue(executing);
    const result = {
      ok: true,
      data: {
        contentBase64: Buffer.from('TOKEN=private-value').toString('base64'),
      },
    };
    await broker.complete(
      'node-1',
      'test-token',
      'session-1',
      executing.id,
      result,
    );
    const saved = tx.serviceWorkspaceOperation.updateMany.mock.calls[0][0].data;
    expect(saved.resultEncrypted).toBeNull();
    expect(JSON.stringify(saved)).not.toContain(result.data.contentBase64);
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...executing,
      status: 'COMPLETED',
      resultHash: saved.resultHash,
    });
    await expect(
      broker.complete(
        'node-1',
        'test-token',
        'session-1',
        executing.id,
        result,
      ),
    ).resolves.toEqual({ ok: true });
    await expect(
      broker.complete('node-1', 'test-token', 'session-1', executing.id, {
        ok: true,
        data: { different: true },
      }),
    ).rejects.toThrow('mismatch');
  });
  it('rechecks ownership under the service lock before accepting a result', async () => {
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...row(),
      status: 'EXECUTING',
    });
    tx.service.findUnique.mockResolvedValue({ nodeId: 'node-1', userId: 99 });
    await expect(
      broker.complete('node-1', 'test-token', 'session-1', row().id, {
        ok: true,
        data: { secret: 'value' },
      }),
    ).rejects.toThrow('ownership changed');
    expect(tx.serviceWorkspaceOperation.updateMany).not.toHaveBeenCalled();
  });
});
