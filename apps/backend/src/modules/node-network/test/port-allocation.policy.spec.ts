import type { Prisma } from '@prisma/client';
import { assertPrimaryPortAvailable } from '../port-allocation.policy';
describe('Minecraft port claims share the node reservation lock', () => {
  const tx = {
    $queryRaw: jest.fn(),
    servicePortAllocation: { findUnique: jest.fn() },
    nodePortReservation: { count: jest.fn(), deleteMany: jest.fn() },
    nodePortPool: { count: jest.fn() },
  };
  beforeEach(() => {
    jest.resetAllMocks();
    tx.nodePortReservation.count.mockResolvedValue(0);
    tx.nodePortPool.count.mockResolvedValue(0);
  });
  it('rejects a port reserved for another service before changing primary allocation', async () => {
    tx.nodePortReservation.count.mockResolvedValue(1);
    await expect(
      assertPrimaryPortAvailable(
        tx as unknown as Prisma.TransactionClient,
        'node',
        'service',
        25565,
      ),
    ).rejects.toThrow('NETWORK_PORT_IN_USE');
    expect(tx.nodePortReservation.deleteMany).not.toHaveBeenCalled();
  });
  it('promotes this service reservation without affecting other ports', async () => {
    await assertPrimaryPortAvailable(
      tx as unknown as Prisma.TransactionClient,
      'node',
      'service',
      25565,
    );
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.nodePortReservation.deleteMany).toHaveBeenCalledWith({
      where: {
        nodeId: 'node',
        serviceId: 'service',
        hostPort: 25565,
        protocol: 'tcp',
      },
    });
  });
  it('rejects new ports outside enabled pools', async () => {
    tx.nodePortPool.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(
      assertPrimaryPortAvailable(
        tx as unknown as Prisma.TransactionClient,
        'node',
        'service',
        25565,
      ),
    ).rejects.toThrow('NETWORK_PORT_OUTSIDE_POOL');
  });
  it('preserves an existing primary allocation outside pools or in a disabled pool', async () => {
    tx.servicePortAllocation.findUnique.mockResolvedValue({
      nodeId: 'node',
      hostPort: 25565,
    });
    tx.nodePortPool.count.mockResolvedValue(1);
    await expect(
      assertPrimaryPortAvailable(
        tx as unknown as Prisma.TransactionClient,
        'node',
        'service',
        25565,
      ),
    ).resolves.toBeUndefined();
    expect(tx.nodePortPool.count).not.toHaveBeenCalled();
  });
});
