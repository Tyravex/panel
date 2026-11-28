import type { PrismaService } from '@/prisma/prisma.service';
import { minecraftPortOptions } from '../minecraft-port-options';
describe('owner Minecraft port suggestions', () => {
  function setup() {
    return {
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
      },
      nodePortPool: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { startPort: 25565, endPort: 25568, isEnabled: true },
          ]),
      },
      servicePortAllocation: {
        findMany: jest.fn().mockResolvedValue([{ hostPort: 25565 }]),
      },
      nodePortReservation: {
        findMany: jest.fn().mockResolvedValue([{ hostPort: 25566 }]),
      },
    };
  }
  it('does not suggest ports occupied by another primary or reservation', async () => {
    const db = setup();
    expect(
      await minecraftPortOptions(
        db as unknown as PrismaService,
        'node',
        'service',
      ),
    ).toEqual({ pooled: true, available: [25567, 25568] });
    expect(db.nodePortReservation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          nodeId: 'node',
          protocol: 'tcp',
          serviceId: { not: 'service' },
        },
      }),
    );
  });
  it('retains this service primary even outside new pools', async () => {
    const db = setup();
    expect(
      (
        await minecraftPortOptions(
          db as unknown as PrismaService,
          'node',
          'service',
          25580,
        )
      ).available,
    ).toContain(25580);
  });
  it('preserves manual mode when there are no pools', async () => {
    const db = setup();
    db.nodePortPool.findMany.mockResolvedValue([]);
    expect(
      await minecraftPortOptions(
        db as unknown as PrismaService,
        'node',
        'service',
      ),
    ).toEqual({ pooled: false, available: [] });
    expect(db.servicePortAllocation.findMany).not.toHaveBeenCalled();
  });
  it('does not suggest disabled pools', async () => {
    const db = setup();
    db.nodePortPool.findMany.mockResolvedValue([
      { startPort: 25565, endPort: 25568, isEnabled: false },
    ]);
    expect(
      await minecraftPortOptions(
        db as unknown as PrismaService,
        'node',
        'service',
      ),
    ).toEqual({ pooled: true, available: [] });
  });
});
