import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsService } from '@/modules/notifications/notifications.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';

/** A test verifies only the requesting administrator's delivery, regardless of the global alert switch. */
export async function deliverSystemAlertTest(
  prisma: PrismaService,
  notifications: NotificationsService,
  gateway: NotificationsGateway,
  actorId: number | null,
) {
  if (!Number.isSafeInteger(actorId) || actorId === null || actorId <= 0)
    throw new Error('INVALID_SYSTEM_ALERT_TEST');
  const actor = await prisma.user.findUnique({
    where: { id: actorId },
    select: { isActive: true },
  });
  if (!actor?.isActive)
    throw new Error('SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE');
  const content =
    'tyravex:system:v1:' +
    JSON.stringify({
      event: 'SYSTEM_ALERT_TEST',
      test: true,
      severity: 'info',
    });
  const notification = await notifications.create(actorId, content);
  await gateway.sendToUser(actorId, notification);
  return { delivered: true };
}
