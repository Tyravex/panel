import { ServiceWorkspaceBroker } from '../service-workspace.broker';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
describe('Workspace membership revocation', () => {
  const previous = process.env.SERVICE_ENVIRONMENT_KEY;
  const tx = {
    user: { findFirst: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn(), findFirst: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    serviceWorkspaceOperation: { findUnique: jest.fn(), updateMany: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
  };
  const nodes = { authenticateNode: jest.fn().mockResolvedValue(true) };
  const agent = {
    getNodeSessionId: () => 'session',
    getNodeCapabilities: () => ['service.workspace.v1', 'service.metrics.v1'],
    isCurrentNodeSession: () => true,
  };
  let broker: ServiceWorkspaceBroker;
  beforeEach(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    jest.resetAllMocks();
    tx.user.findFirst.mockResolvedValue({ id: 2 });
    nodes.authenticateNode.mockResolvedValue(true);
    tx.service.findUnique.mockResolvedValue({
      userId: 1,
      nodeId: 'node',
      installStatus: 'INSTALLED',
    });
    tx.service.findFirst.mockResolvedValue({
      nodeId: 'node',
      installStatus: 'INSTALLED',
    });
    tx.serviceMember.findUnique.mockResolvedValue({
      permissions: ['service:view', 'service:files:read'],
      user: { isActive: true },
    });
    tx.serviceWorkspaceOperation.updateMany.mockResolvedValue({ count: 1 });
    broker = new ServiceWorkspaceBroker(
      db as never,
      nodes as never,
      agent as never,
    );
  });
  afterEach(() => broker.onModuleDestroy());
  afterAll(() => {
    if (previous === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = previous;
  });
  const stored = () => ({
    id: 'operation',
    serviceId: 'service',
    actorId: 2,
    administrative: false,
    nodeId: 'node',
    sessionId: 'session',
    operation: 'files.read',
    status: 'EXECUTING',
    expiresAt: new Date(Date.now() + 60000),
    service: { userId: 1, nodeId: 'node' },
    requestEncrypted: encryptServiceEnvironment('workspace:service', {
      payload: '{"path":"/bot.js"}',
      access: JSON.stringify({
        ownerId: 1,
        required: ['service:view', 'service:files:read'],
      }),
    }),
  });
  it('blocks sensitive file reads before any agent request is prepared', async () => {
    await expect(
      broker.execute(2, 'service', 'files.read', { path: '/.env' }),
    ).rejects.toThrow('PERMISSION_REQUIRED');
  });
  it('does not deliver a private result after membership has been removed', async () => {
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue(stored());
    tx.serviceMember.findUnique.mockResolvedValue(null);
    await expect(
      broker.complete('node', 'test-token', 'session', 'operation', {
        ok: true,
        data: { contentBase64: 'private' },
      }),
    ).rejects.toThrow('not found');
    expect(tx.serviceWorkspaceOperation.updateMany).not.toHaveBeenCalled();
  });
  it('rechecks membership before returning an already cached observation', async () => {
    const execute = jest
      .spyOn(broker, 'execute')
      .mockResolvedValue({ running: true });
    await expect(broker.metrics(2, 'service')).resolves.toMatchObject({
      running: true,
    });
    tx.serviceMember.findUnique.mockResolvedValue(null);
    await expect(broker.metrics(2, 'service')).rejects.toThrow('not found');
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it('does not claim an owner request after their account is disabled, including a change under the service lock', async () => {
    const request = { ...stored(), actorId: 1, status: 'SENT' };
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue(request);
    tx.user.findFirst
      .mockResolvedValueOnce({ id: 1 })
      .mockResolvedValueOnce(null);
    await expect(
      broker.deliver('node', 'test-token', 'session', 'operation'),
    ).rejects.toThrow('ACTOR_ACCESS_REVOKED');
    expect(tx.serviceWorkspaceOperation.updateMany).not.toHaveBeenCalled();
  });
  it('does not return an admin result after the required global permission is revoked', async () => {
    tx.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...stored(),
      administrative: true,
      requestEncrypted: encryptServiceEnvironment('workspace:service', {
        payload: '{"path":"/bot.js"}',
        access: JSON.stringify({
          ownerId: 1,
          required: ['service:view', 'service:files:read'],
          administrativeRequired: ['service:manage:any'],
        }),
      }),
    });
    tx.user.findFirst.mockResolvedValue(null);
    await expect(
      broker.complete('node', 'test-token', 'session', 'operation', {
        ok: true,
        data: { contentBase64: 'private' },
      }),
    ).rejects.toThrow('ACTOR_ACCESS_REVOKED');
    expect(tx.serviceWorkspaceOperation.updateMany).not.toHaveBeenCalled();
    expect(tx.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 2,
        isActive: true,
        AND: [
          {
            roles: {
              some: {
                role: { permissions: { some: { name: 'service:manage:any' } } },
              },
            },
          },
        ],
      },
      select: { id: true },
    });
  });
});
