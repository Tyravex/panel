import { steamInstallProject } from '../steam-install-project';
describe('Valheim UDP pair allocation', () => {
  function setup() {
    const tx = {
      $queryRaw: jest.fn(),
      nodePortPool: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { startPort: 2456, endPort: 2460, isEnabled: true },
          ]),
      },
      servicePortAllocation: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
      },
      nodePortReservation: {
        findMany: jest.fn().mockResolvedValue([{ hostPort: 2457 }]),
        create: jest.fn(),
        findFirst: jest.fn(),
      },
    };
    return tx;
  }
  it('finds a free consecutive pair in the UDP pool and reserves both ports under the node lock', async () => {
    const tx = setup();
    expect(await steamInstallProject(tx as never, 'service', 'node')).toEqual({
      kind: 'steam',
      appId: 896660,
      hostPort: 2458,
      subdirectory: '.',
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.servicePortAllocation.create).toHaveBeenCalledWith({
      data: {
        serviceId: 'service',
        nodeId: 'node',
        hostPort: 2458,
        protocol: 'udp',
      },
    });
    expect(tx.nodePortReservation.create).toHaveBeenCalledWith({
      data: {
        serviceId: 'service',
        nodeId: 'node',
        hostPort: 2459,
        protocol: 'udp',
        label: 'valheim-query',
      },
    });
  });
  it('does not allocate outside configured pools', async () => {
    const tx = setup();
    tx.nodePortPool.findMany.mockResolvedValue([
      { startPort: 2456, endPort: 2457, isEnabled: true },
    ]);
    await expect(
      steamInstallProject(tx as never, 'service', 'node'),
    ).rejects.toThrow('STEAM_PORT_PAIR_UNAVAILABLE');
    expect(tx.servicePortAllocation.create).not.toHaveBeenCalled();
  });
  it('preserves an existing allocation when restarting the service', async () => {
    const tx = setup();
    tx.servicePortAllocation.findUnique.mockResolvedValue({
      nodeId: 'node',
      protocol: 'udp',
      hostPort: 2456,
    } as never);
    tx.nodePortReservation.findFirst.mockResolvedValue({ id: 'query' });
    expect(
      (await steamInstallProject(tx as never, 'service', 'node')).hostPort,
    ).toBe(2456);
    expect(tx.servicePortAllocation.create).not.toHaveBeenCalled();
  });
});
