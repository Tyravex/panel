import type { PrismaService } from '@/prisma/prisma.service';
import { NodeAddressesService } from '../node-addresses.service';

describe('address lifecycle and resource protection', () => {
  const input = {
    name: 'Games',
    host: 'games.example.com',
    alias: null,
    bindIp: null,
    ipv4: null,
    ipv6: null,
    isDefault: true,
    isEnabled: true,
  };
  function fixture(used = false) {
    const row = {
      ...input,
      id: 'address',
      nodeId: 'node',
      bindIp: '0.0.0.0',
      _count: {
        allocations: used ? 1 : 0,
        pools: used ? 1 : 0,
        reservations: 0,
      },
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'node' }]),
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(row),
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn(),
        update: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        delete: jest.fn(),
      },
      node: { update: jest.fn() },
      servicePortAllocation: { findMany: jest.fn().mockResolvedValue([]) },
      serviceDomain: {
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn(),
      },
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      $transaction: (run: (value: typeof tx) => unknown) => run(tx),
    };
    return {
      tx,
      service: new NodeAddressesService(db as unknown as PrismaService),
    };
  }
  it('never updates or removes an address belonging to another node', async () => {
    const { tx, service } = fixture();
    tx.nodeAddress.findFirst.mockResolvedValue(null);
    await expect(service.save(1, 'node', input, 'foreign')).rejects.toThrow(
      'NETWORK_ADDRESS_NOT_FOUND',
    );
    await expect(service.remove(1, 'node', 'foreign')).rejects.toThrow(
      'NETWORK_ADDRESS_NOT_FOUND',
    );
    expect(tx.nodeAddress.update).not.toHaveBeenCalled();
    expect(tx.nodeAddress.delete).not.toHaveBeenCalled();
  });
  it('protects both in-use bind interfaces and address deletion', async () => {
    const { tx, service } = fixture(true);
    await expect(
      service.save(1, 'node', { ...input, bindIp: '192.168.1.2' }, 'address'),
    ).rejects.toThrow('NETWORK_ADDRESS_IN_USE');
    await expect(service.remove(1, 'node', 'address')).rejects.toThrow(
      'NETWORK_ADDRESS_IN_USE',
    );
    expect(tx.nodeAddress.delete).not.toHaveBeenCalled();
  });
  it('can disable new allocations without deleting pools or existing assignments', async () => {
    const { tx, service } = fixture(true);
    await service.save(
      1,
      'node',
      { ...input, isEnabled: false, isDefault: false },
      'address',
    );
    expect(tx.nodeAddress.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isEnabled: false,
          isDefault: false,
        }) as unknown,
      }),
    );
    expect(tx.nodeAddress.delete).not.toHaveBeenCalled();
  });
  it('changes the default under a node lock and records an audit entry', async () => {
    const { tx, service } = fixture();
    await service.save(1, 'node', input, 'address');
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.nodeAddress.updateMany).toHaveBeenCalledWith({
      where: { nodeId: 'node', isDefault: true },
      data: { isDefault: false },
    });
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: 1,
          action: 'NODE_ADDRESS_UPDATED',
          metadata: { addressId: 'address' },
        }) as unknown,
      }),
    );
  });
});
