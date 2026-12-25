import { ServiceWorkspaceBroker } from '../service-workspace.broker';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';

describe('support workspace agent dispatch', () => {
  const key = process.env.SERVICE_ENVIRONMENT_KEY;
  const ticketId = '11111111-1111-4111-8111-111111111111';
  const grantId = '22222222-2222-4222-8222-222222222222';
  let tx: ReturnType<typeof createTxFixture>;
  function createTxFixture() {
    return {
      $queryRaw: jest.fn(),
      $executeRaw: jest.fn(),
      user: { findFirst: jest.fn().mockResolvedValue({ id: 2 }) },
      service: {
        findUnique: jest.fn().mockResolvedValue({ nodeId: 'node', userId: 1 }),
      },
      serviceWorkspaceOperation: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
  }
  let db: {
    $transaction: (fn: (transaction: typeof tx) => unknown) => unknown;
    serviceWorkspaceOperation: {
      findUnique: jest.Mock<Promise<Record<string, unknown>>, []>;
    };
  };
  let broker: ServiceWorkspaceBroker;
  beforeAll(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
  });
  afterAll(() => {
    if (key === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = key;
  });
  beforeEach(() => {
    tx = createTxFixture();
    const row = {
      id: 'request',
      serviceId: 'service',
      nodeId: 'node',
      sessionId: 'session',
      actorId: 2,
      administrative: false,
      service: { nodeId: 'node', userId: 1 },
      expiresAt: new Date(Date.now() + 60000),
      operation: 'files.read',
      status: 'SENT',
      requestEncrypted: encryptServiceEnvironment('workspace:service', {
        payload: JSON.stringify({ path: '/bot.js' }),
        support: JSON.stringify({ ticketId, grantId, ownerId: 1 }),
      }),
    };
    db = {
      $transaction: (fn: (transaction: typeof tx) => unknown) => fn(tx),
      serviceWorkspaceOperation: {
        findUnique: jest
          .fn<Promise<Record<string, unknown>>, []>()
          .mockResolvedValue(row),
      },
    };
    broker = new ServiceWorkspaceBroker(
      db as unknown as ConstructorParameters<typeof ServiceWorkspaceBroker>[0],
      { authenticateNode: jest.fn().mockResolvedValue(true) } as never,
      { isCurrentNodeSession: jest.fn().mockReturnValue(true) } as never,
    );
  });
  it('authorizes a bound grant again before an agent can claim the operation', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: 'plugin' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'plugin' }])
      .mockResolvedValueOnce([
        {
          status: 'ACTIVE',
          expiresAt: new Date('2030-01-01'),
          scopes: ['files:read'],
          staffId: 2,
          ownerId: 1,
          currentOwnerId: 1,
          ticketStatus: 'OPEN',
        },
      ]);
    expect(
      await broker.deliver('node', 'token', 'session', 'request'),
    ).toMatchObject({ args: { path: '/bot.js' } });
    expect(tx.serviceWorkspaceOperation.updateMany).toHaveBeenCalledTimes(1);
  });
  it('rejects a queued operation after revocation and does not claim it', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: 'plugin' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'plugin' }])
      .mockResolvedValueOnce([
        {
          status: 'REVOKED',
          expiresAt: new Date('2030-01-01'),
          scopes: ['files:read'],
          staffId: 2,
          ownerId: 1,
          currentOwnerId: 1,
          ticketStatus: 'OPEN',
        },
      ]);
    await expect(
      broker.deliver('node', 'token', 'session', 'request'),
    ).rejects.toThrow('SUPPORT_ACCESS_INACTIVE');
    expect(tx.serviceWorkspaceOperation.updateMany).not.toHaveBeenCalled();
  });
  it('rejects a service ownership transfer even with an encrypted grant context', async () => {
    db.serviceWorkspaceOperation.findUnique.mockResolvedValue({
      ...(await db.serviceWorkspaceOperation.findUnique()),
      service: { nodeId: 'node', userId: 3 },
    });
    await expect(
      broker.deliver('node', 'token', 'session', 'request'),
    ).rejects.toThrow('ownership changed');
  });
});
