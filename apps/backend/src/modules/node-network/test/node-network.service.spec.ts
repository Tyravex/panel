import { NodeNetworkService } from '../node-network.service';
import type { PrismaService } from '@/prisma/prisma.service';
describe('node pool reservations and service scope', () => {
  function setup() {
    const tx = {
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'address' }),
        update: jest.fn(),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'node' }]),
      node: {
        findUnique: jest.fn().mockResolvedValue({ id: 'node' }),
        update: jest.fn(),
      },
      nodePortPool: {
        findFirst: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      nodePortReservation: {
        updateMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'reservation' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      servicePortAllocation: {
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn(),
      },
      service: {
        findUnique: jest.fn().mockResolvedValue({ nodeId: 'node' }),
        findFirst: jest.fn(),
      },
      adminAuditLog: { create: jest.fn() },
    };
    const prisma = {
      ...tx,
      $transaction: jest.fn(
        (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };
    return {
      tx,
      service: new NodeNetworkService(prisma as unknown as PrismaService),
    };
  }
  it('saves localhost only as connection metadata', async () => {
    const { service, tx } = setup();
    await service.host(7, 'node', { connectionHost: 'localhost' });
    expect(tx.node.update).toHaveBeenCalledWith({
      where: { id: 'node' },
      data: { connectionHost: 'localhost' },
    });
  });
  it('does not release the query port managed by a Valheim installation', async () => {
    const { service, tx } = setup();
    tx.nodePortReservation.findFirst.mockResolvedValue({
      id: 'query',
      label: 'valheim-query',
      service: { egg: null },
    });
    await expect(service.release(7, 'node', 'query')).rejects.toThrow(
      'NETWORK_MANAGED_PORT',
    );
    expect(tx.nodePortReservation.deleteMany).not.toHaveBeenCalled();
  });
  it('rejects overlapping pools', async () => {
    const { service, tx } = setup();
    await expect(
      service.pool(7, 'node', {
        startPort: 25565,
        endPort: 25575,
        protocol: 'tcp',
        label: '',
        isEnabled: true,
      }),
    ).rejects.toThrow('NETWORK_POOL_OVERLAP');
    expect(tx.nodePortPool.create).not.toHaveBeenCalled();
  });
  it('cannot reserve a service on a different node', async () => {
    const { service, tx } = setup();
    tx.service.findUnique.mockResolvedValue({ nodeId: 'other' });
    await expect(
      service.reserve(7, 'node', {
        serviceId: 'service',
        port: 25565,
        protocol: 'tcp',
        label: '',
      }),
    ).rejects.toThrow('NETWORK_SERVICE_NODE_MISMATCH');
    expect(tx.nodePortReservation.create).not.toHaveBeenCalled();
  });
  it('rejects a port occupied by the existing Minecraft allocation', async () => {
    const { service, tx } = setup();
    tx.servicePortAllocation.count.mockResolvedValue(1);
    await expect(
      service.reserve(7, 'node', {
        serviceId: 'service',
        port: 25565,
        protocol: 'tcp',
        label: '',
      }),
    ).rejects.toThrow('NETWORK_PORT_IN_USE');
    expect(tx.nodePortReservation.create).not.toHaveBeenCalled();
  });
  it('reserves UDP separately without publishing it to the agent', async () => {
    const { service, tx } = setup();
    await service.reserve(7, 'node', {
      serviceId: 'service',
      port: 25565,
      protocol: 'udp',
      label: 'query',
    });
    expect(tx.nodePortReservation.create).toHaveBeenCalledWith({
      data: {
        nodeId: 'node',
        serviceId: 'service',
        hostPort: 25565,
        protocol: 'udp',
        label: 'query',
        addressId: null,
        bindIp: '0.0.0.0',
      },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });
  it('retains pools that still have allocated ports', async () => {
    const { service, tx } = setup();
    tx.nodePortPool.findFirst.mockResolvedValue({
      startPort: 25565,
      endPort: 25575,
      protocol: 'tcp',
    });
    tx.servicePortAllocation.count.mockResolvedValue(1);
    await expect(service.removePool(7, 'node', 'pool')).rejects.toThrow(
      'NETWORK_POOL_IN_USE',
    );
    expect(tx.nodePortPool.delete).not.toHaveBeenCalled();
  });
  it('never returns another owner service addresses', async () => {
    const { service, tx } = setup();
    tx.service.findFirst.mockResolvedValue(null);
    await expect(service.service('foreign', 7)).rejects.toThrow(
      'NETWORK_SERVICE_NOT_FOUND',
    );
    expect(tx.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign', userId: 7 } }),
    );
  });
});
