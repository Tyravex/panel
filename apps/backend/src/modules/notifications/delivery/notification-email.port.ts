import type { Prisma } from '@prisma/client';

export const NOTIFICATION_EMAIL_DELIVERY = Symbol(
  'NOTIFICATION_EMAIL_DELIVERY',
);
export interface NotificationEmailDeliveryPort {
  enqueue(
    notification: { id: number; userId: number; occurrences?: number },
    tx: Prisma.TransactionClient,
  ): Promise<void>;
}
