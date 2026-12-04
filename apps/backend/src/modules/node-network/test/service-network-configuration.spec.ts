import type { PrismaService } from '@/prisma/prisma.service';
import type { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceNetworkConfigurationService } from '../service-network-configuration.service';

describe('service network configuration fencing', () => {
  const revision = new Date('2026-11-27T01:00:00Z');
  function setup() {
    const row = {
      id: 'service',
      userId: 7,
      nodeId: 'node',
      updatedAt: revision,
      installStatus: 'INSTALLED',
      egg: { manifest: { category: 'bot' } },
    };
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ jobs: 'stable', mutations: 'stable' }]),
      service: {
        findUnique: jest.fn().mockResolvedValue(row),
        update: jest.fn(),
      },
      job: { count: jest.fn().mockResolvedValue(0) },
      serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) },
      serviceScheduleRun: { count: jest.fn().mockResolvedValue(0) },
      serviceDomain: {
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn(),
      },
      servicePortAllocation: { deleteMany: jest.fn() },
      nodePortReservation: { deleteMany: jest.fn() },
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      service: { findFirst: jest.fn().mockResolvedValue(row) },
      $queryRaw: tx.$queryRaw,
      $transaction: jest.fn((run: (transaction: typeof tx) => unknown) =>
        Promise.resolve(run(tx)),
      ),
    };
    const agent = {
      getNodeSessionId: jest.fn().mockReturnValue('session'),
      getNodeCapabilities: jest
        .fn()
        .mockReturnValue(['service.metrics.v1', 'service.network.v1']),
    };
    const workspace = {
      execute: jest.fn().mockResolvedValue({ running: false }),
    };
    return {
      tx,
      row,
      db,
      agent,
      workspace,
      service: new ServiceNetworkConfigurationService(
        db as unknown as PrismaService,
        workspace as unknown as ServiceWorkspaceBroker,
        agent as unknown as AgentWebSocketLifecycle,
      ),
    };
  }
  const input = { expectedUpdatedAt: revision.toISOString(), enabled: false };
  it.each([7, 99])(
    'rejects owner network mutations for actor %s before contacting the database or agent',
    async (actor) => {
      const { service, db, workspace, tx } = setup();
      await expect(
        service.save(
          actor,
          'service',
          { ...input, enabled: true, hostPort: 25566, addressId: 'other' },
          actor,
        ),
      ).rejects.toThrow('NETWORK_ADMIN_MANAGED');
      expect(db.service.findFirst).not.toHaveBeenCalled();
      expect(workspace.execute).not.toHaveBeenCalled();
      expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
    },
  );
  it('requires a fresh stopped reply instead of cached metrics and keeps read-only operations available', async () => {
    const { service, workspace, tx } = setup();
    await service.save(7, 'service', input);
    expect(workspace.execute).toHaveBeenCalledWith(
      7,
      'service',
      'runtime.metrics',
    );
    expect(tx.servicePortAllocation.deleteMany).toHaveBeenCalled();
    expect(tx.serviceWorkspaceOperation.count).toHaveBeenCalledWith(
      expect.objectContaining<unknown>({
        where: expect.objectContaining<unknown>({
          status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
          operation: expect.objectContaining<unknown>({
            notIn: expect.arrayContaining<unknown>([
              'runtime.metrics',
            ]) as unknown,
          }) as unknown,
        }) as unknown,
      }) as unknown,
    );
  });
  it.each([true, undefined, null])(
    'rejects unconfirmed stopped state %s',
    async (running) => {
      const { service, workspace, tx } = setup();
      workspace.execute.mockResolvedValue({ running });
      await expect(service.save(7, 'service', input)).rejects.toThrow(
        'NETWORK_STOP_CONFIRMATION_REQUIRED',
      );
      expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
    },
  );
  it('checks ownership before contacting the agent', async () => {
    const { service, db, workspace } = setup();
    db.service.findFirst.mockResolvedValue(null);
    await expect(service.save(99, 'service', input)).rejects.toThrow(
      'NETWORK_SERVICE_NOT_FOUND',
    );
    expect(workspace.execute).not.toHaveBeenCalled();
  });
  it('rejects session changes after the stopped reply', async () => {
    const { service, agent, tx } = setup();
    agent.getNodeSessionId.mockReturnValueOnce('old').mockReturnValue('new');
    await expect(service.save(7, 'service', input)).rejects.toThrow(
      'NETWORK_STOP_CONFIRMATION_REQUIRED',
    );
    expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
  });
  it.each(['job', 'serviceWorkspaceOperation', 'serviceScheduleRun'] as const)(
    'blocks when %s reserves the service',
    async (delegate) => {
      const { service, tx } = setup();
      tx[delegate].count.mockResolvedValue(1);
      await expect(service.save(7, 'service', input)).rejects.toThrow(
        'NETWORK_CONFIGURATION_LOCKED',
      );
      expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
    },
  );
  it('preserves active domains when disabling network and blocks active DNS leases', async () => {
    const { service, tx } = setup();
    tx.serviceDomain.count.mockResolvedValueOnce(1);
    await expect(service.save(7, 'service', input)).rejects.toThrow();
    expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
  });
  it('rejects stale revisions and disabling required game ports', async () => {
    const { service, row, tx } = setup();
    await expect(
      service.save(7, 'service', {
        ...input,
        expectedUpdatedAt: new Date(0).toISOString(),
      }),
    ).rejects.toThrow('NETWORK_CONFIGURATION_CHANGED');
    row.egg.manifest = { category: 'server' };
    await expect(service.save(7, 'service', input)).rejects.toThrow(
      'NETWORK_REQUIRED_BY_EGG',
    );
    expect(tx.servicePortAllocation.deleteMany).not.toHaveBeenCalled();
  });
});
