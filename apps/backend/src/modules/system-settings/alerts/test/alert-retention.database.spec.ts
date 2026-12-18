import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { cleanAlertHistory } from '../incidents/alert-retention';
requireIntegrationDatabase();
describe('Opt-in alert retention preserves active and unread evidence', () => {
  const suffix = randomUUID(),
    old = new Date(Date.now() - 10 * 86400000);
  let prisma: PrismaService, userId: number, incidentId: string;
  const ids: number[] = [];
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    userId = (
      await prisma.user.create({
        data: {
          username: `retention-${suffix}`,
          email: `${suffix}@example.invalid`,
          password: 'isolated-test-only',
        },
      })
    ).id;
    incidentId = (
      await prisma.systemAlertIncident.create({
        data: {
          sourceKey: `nodeOffline:retention-${suffix}`,
          event: 'nodeOffline',
          resourceId: suffix,
          resourceName: 'Isolated active node',
          openedAt: old,
          lastObservedAt: old,
          active: true,
        },
      })
    ).id;
    for (const entry of [
      { read: true, incidentId },
      { read: true },
      { read: false },
    ])
      ids.push(
        (
          await prisma.notification.create({
            data: {
              userId,
              content: 'Isolated retention fixture',
              createdAt: old,
              lastOccurredAt: old,
              ...entry,
            },
          })
        ).id,
      );
    await prisma.notificationDelivery.create({
      data: {
        notificationId: ids[0],
        channel: 'email',
        deliveryRevision: 1,
        status: 'ACCEPTED',
        updatedAt: old,
      },
    });
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.notification.deleteMany({ where: { userId } });
      await prisma.systemAlertIncident.deleteMany({
        where: { id: incidentId },
      });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.$disconnect();
    }
  });
  it('does not remove anything unless a retention period is explicitly enabled', async () => {
    await cleanAlertHistory(prisma, undefined);
    expect(await prisma.notification.count({ where: { userId } })).toBe(3);
  });
  it('removes expired read history while preserving active incidents, their deliveries and unread entries', async () => {
    await cleanAlertHistory(prisma, {
      notificationDays: 1,
      incidentDays: 1,
      deliveryDays: 1,
    });
    expect(
      (
        await prisma.notification.findMany({
          where: { userId },
          select: { id: true },
        })
      )
        .map((row) => row.id)
        .sort(),
    ).toEqual([ids[0], ids[2]].sort());
    expect(
      await prisma.systemAlertIncident.count({ where: { id: incidentId } }),
    ).toBe(1);
    expect(
      await prisma.notificationDelivery.count({
        where: { notificationId: ids[0] },
      }),
    ).toBe(1);
  });
  it('rejects invalid limits before executing any deletion', async () => {
    await expect(
      cleanAlertHistory(prisma, {
        notificationDays: 1,
        incidentDays: -1,
        deliveryDays: 1,
      }),
    ).rejects.toThrow('INVALID_ALERT_RETENTION');
    expect(await prisma.notification.count({ where: { userId } })).toBe(2);
  });
});
