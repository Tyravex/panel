import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsService } from '@/modules/notifications/notifications.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_CATEGORIES,
  type NotificationSeverity,
  type NotificationChannel,
  type NotificationCategory,
} from '@shared/types';

/** A test verifies only the requesting administrator's delivery, regardless of the global alert switch. */
export async function deliverSystemAlertTest(
  prisma: PrismaService,
  notifications: NotificationsService,
  gateway: NotificationsGateway,
  actorId: number | null,
  input: Record<string, unknown> = {},
) {
  if (!Number.isSafeInteger(actorId) || actorId === null || actorId <= 0)
    throw new Error('INVALID_SYSTEM_ALERT_TEST');
  const severity = (input.severity ?? 'info') as NotificationSeverity,
    channel = (input.channel ?? 'panel') as NotificationChannel,
    category = (input.category ?? 'GENERAL') as NotificationCategory;
  if (
    !NOTIFICATION_SEVERITIES.includes(severity) ||
    !NOTIFICATION_CHANNELS.includes(channel) ||
    !NOTIFICATION_CATEGORIES.includes(category)
  )
    throw new Error('INVALID_SYSTEM_ALERT_TEST');
  const actor = await prisma.user.findUnique({
    where: { id: actorId },
    select: {
      isActive: true,
      roles: {
        select: {
          role: { select: { permissions: { select: { name: true } } } },
        },
      },
    },
  });
  if (!actor?.isActive)
    throw new Error('SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE');
  const permissions = actor.roles.flatMap((binding) =>
    binding.role.permissions.map((item) => item.name),
  );
  if (
    !permissions.includes('system:manage') ||
    !permissions.includes('system:read')
  )
    throw new Error('SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE');
  const content =
    'tyravex:system:v1:' +
    JSON.stringify({
      event: 'SYSTEM_ALERT_TEST',
      test: true,
      severity,
    });
  const notification = await notifications.create(actorId, content, {
    audience: 'ADMIN',
    eventKey: 'SYSTEM_ALERT_TEST',
    category,
    severity,
    isTest: true,
    testChannel: channel,
  });
  await gateway.sendToUser(actorId, notification);
  return { delivered: true };
}
