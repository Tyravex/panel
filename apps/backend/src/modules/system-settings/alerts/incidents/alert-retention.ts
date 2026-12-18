import type { PrismaService } from '@/prisma/prisma.service';
import type { AlertManagementConfiguration } from '@shared/types';
/** Independent, opt-in retention. Active incidents, unread evidence and pending sends are never removed. */
export async function cleanAlertHistory(
  prisma: PrismaService,
  retention: AlertManagementConfiguration['retention'],
  now = new Date(),
) {
  const limits = retention ?? {
    notificationDays: 0,
    incidentDays: 0,
    deliveryDays: 0,
  };
  if (
    Object.values(limits).some(
      (days) => !Number.isSafeInteger(days) || days < 0 || days > 3650,
    )
  )
    throw new Error('INVALID_ALERT_RETENTION');
  if (
    !Object.values(limits).some(
      (days) => Number.isSafeInteger(days) && days > 0 && days <= 3650,
    )
  )
    return;
  await prisma.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw<
      { locked: boolean }[]
    >`SELECT pg_try_advisory_xact_lock(847226, 1) AS locked`;
    if (!lock?.locked) return;
    const cutoff = (days: number) => new Date(now.getTime() - days * 86400000);
    if (limits.deliveryDays > 0)
      await tx.$executeRaw`
    WITH expired AS (SELECT d.id FROM "NotificationDelivery" d JOIN "Notification" n ON n.id=d."notificationId"
    WHERE d.status NOT IN ('QUEUED','RUNNING') AND d."updatedAt"<${cutoff(limits.deliveryDays)}
      AND NOT EXISTS(SELECT 1 FROM "SystemAlertIncident" i WHERE i.id=n."incidentId" AND i.active=TRUE)
    ORDER BY d."updatedAt",d.id LIMIT 250 FOR UPDATE OF d SKIP LOCKED)
    DELETE FROM "NotificationDelivery" d USING expired e WHERE d.id=e.id`;
    if (limits.notificationDays > 0)
      await tx.$executeRaw`
    WITH expired AS (SELECT n.id FROM "Notification" n WHERE n.read=TRUE AND n."lastOccurredAt"<${cutoff(limits.notificationDays)}
      AND NOT EXISTS(SELECT 1 FROM "SystemAlertIncident" i WHERE i.id=n."incidentId" AND i.active=TRUE)
      AND NOT EXISTS(SELECT 1 FROM "Notification" ref WHERE ref."supersededById"=n.id OR ref."relatedNotificationId"=n.id)
      AND NOT EXISTS(SELECT 1 FROM "NotificationDelivery" d WHERE d."notificationId"=n.id)
    ORDER BY n."lastOccurredAt",n.id LIMIT 250 FOR UPDATE OF n SKIP LOCKED)
    DELETE FROM "Notification" n USING expired e WHERE n.id=e.id`;
    if (limits.incidentDays > 0)
      await tx.$executeRaw`
    WITH expired AS (SELECT i.id FROM "SystemAlertIncident" i WHERE i.active=FALSE AND i."recoveredAt"<${cutoff(limits.incidentDays)}
      AND NOT EXISTS(SELECT 1 FROM "Notification" n WHERE n."incidentId"=i.id)
    ORDER BY i."recoveredAt",i.id LIMIT 250 FOR UPDATE OF i SKIP LOCKED)
    DELETE FROM "SystemAlertIncident" i USING expired e WHERE i.id=e.id`;
  });
}
