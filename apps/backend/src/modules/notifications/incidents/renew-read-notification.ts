import type { Prisma } from '@prisma/client';

/** Preserve the read receipt and start a fresh inbox entry for a later serious reminder.
 * Stage the new row without its incident relation so the existing canonical-recipient
 * unique index remains valid throughout the transaction. No intermediate row is published. */
export async function renewReadNotification(
  tx: Prisma.TransactionClient,
  previousId: number,
  data: Prisma.NotificationUncheckedCreateInput,
) {
  const next = await tx.notification.create({
    data: {
      ...data,
      incidentId: null,
      read: false,
      relatedNotificationId: previousId,
    },
  });
  await tx.notification.update({
    where: { id: previousId },
    data: { supersededById: next.id },
  });
  // Retire only sends that have not started. Provider-accepted or uncertain outcomes
  // remain intact, and an in-flight sender still performs its final source check.
  await tx.notificationDelivery.updateMany({
    where: { notificationId: previousId, status: 'QUEUED' },
    data: { status: 'CANCELLED', lastErrorCode: 'superseded' },
  });
  return data.incidentId
    ? tx.notification.update({
        where: { id: next.id },
        data: { incidentId: data.incidentId },
      })
    : next;
}
