import { steamInstallProject } from '../steam-install-project';
describe('Valheim UDP pair allocation', () => {
  function setup() {
    const tx = {
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
      $queryRaw: jest.fn(),
      nodePortPool: {
        findMany: jest.fn().mockResolvedValue([
          {
            protocol: 'udp',
            startPort: 2456,
            endPort: 2460,
            isEnabled: true,
          },
        ]),
      },
      servicePortAllocation: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn(),
      },
      nodePortReservation: {
        findMany: jest.fn().mockResolvedValue([
          {
            nodeId: 'node',
            hostPort: 2457,
            protocol: 'udp',
            label: 'unrelated',
          },
        ]),
        create: jest.fn(),
        findFirst: jest.fn(),
        deleteMany: jest.fn(),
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
    expect(tx.servicePortAllocation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          serviceId: 'service',
          nodeId: 'node',
          hostPort: 2458,
          protocol: 'udp',
          addressId: null,
          bindIp: '0.0.0.0',
        },
      }),
    );
    expect(tx.nodePortReservation.create).toHaveBeenCalledWith({
      data: {
        serviceId: 'service',
        nodeId: 'node',
        hostPort: 2459,
        protocol: 'udp',
        label: 'valheim-query',
        addressId: null,
        bindIp: '0.0.0.0',
      },
    });
  });
  it('does not allocate outside configured pools', async () => {
    const tx = setup();
    tx.nodePortPool.findMany.mockResolvedValue([
      { protocol: 'udp', startPort: 2456, endPort: 2457, isEnabled: true },
    ]);
    await expect(
      steamInstallProject(tx as never, 'service', 'node'),
    ).rejects.toThrow('NETWORK_PORT_GROUP_UNAVAILABLE');
    expect(tx.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it('preserves an existing allocation when restarting the service', async () => {
    const tx = setup();
    tx.servicePortAllocation.findUnique.mockResolvedValue({
      nodeId: 'node',
      protocol: 'udp',
      hostPort: 2456,
    } as never);
    tx.nodePortReservation.findMany.mockImplementation(
      ({ where }: { where: { serviceId: unknown } }) =>
        Promise.resolve(
          where.serviceId === 'service'
            ? [
                {
                  nodeId: 'node',
                  protocol: 'udp',
                  hostPort: 2457,
                  label: 'valheim-query',
                },
              ]
            : [],
        ),
    );
    expect(
      (await steamInstallProject(tx as never, 'service', 'node')).hostPort,
    ).toBe(2456);
    expect(tx.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
});
