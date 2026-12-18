import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
export interface DeliveryLease {
  id: string;
  token: string;
  attempt: number;
}
const skipCodes = new Set([
  'unavailable',
  'superseded',
  'recipientUnavailable',
  'accessRevoked',
  'muted',
  'mailUnavailable',
  'silenced',
]);
@Injectable()
export class NotificationDeliveryRepository {
  constructor(private readonly prisma: PrismaService) {}
  async recoverExpired() {
    return this.prisma.$transaction(async (tx) => {
      // Bound recovery work and let concurrent workers skip leases already locked elsewhere.
      const candidates = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "NotificationDelivery"
        WHERE status = 'RUNNING' AND "leaseUntil" < CURRENT_TIMESTAMP
        ORDER BY "leaseUntil", id LIMIT 250 FOR UPDATE SKIP LOCKED`;
      if (!candidates.length) return 0;
      const expired = await tx.notificationDelivery.updateManyAndReturn({
        where: {
          id: { in: candidates.map((row) => row.id) },
          status: 'RUNNING',
        },
        data: {
          status: 'FAILED',
          lastErrorCode: 'DELIVERY_RESULT_UNKNOWN',
          leaseToken: null,
          leaseUntil: null,
        },
        select: { id: true },
      });
      if (expired.length)
        await tx.notificationDeliveryAttempt.updateMany({
          where: {
            deliveryId: { in: expired.map((row) => row.id) },
            status: 'RUNNING',
          },
          data: {
            status: 'FAILED',
            errorCode: 'DELIVERY_RESULT_UNKNOWN',
            finishedAt: new Date(),
          },
        });
      return expired.length;
    });
  }
  enqueue(
    tx: Prisma.TransactionClient,
    notification: { id: number; deliveryRevision: number },
  ) {
    return tx.notificationDelivery.upsert({
      where: {
        notificationId_channel_deliveryRevision: {
          notificationId: notification.id,
          channel: 'email',
          deliveryRevision: notification.deliveryRevision,
        },
      },
      create: {
        notificationId: notification.id,
        channel: 'email',
        deliveryRevision: notification.deliveryRevision,
      },
      update: {},
    });
  }
  async begin(
    notificationId: number,
    userId: number,
    deliveryRevision?: number,
  ): Promise<DeliveryLease | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847224, hashtext(${`email:${notificationId}`}))::text`;
      const notification = await tx.notification.findUnique({
        where: { id: notificationId },
        select: { userId: true, deliveryRevision: true, supersededById: true },
      });
      if (
        !notification ||
        notification.userId !== userId ||
        notification.supersededById ||
        (deliveryRevision !== undefined &&
          notification.deliveryRevision !== deliveryRevision)
      )
        return null;
      const row = await this.enqueue(tx, {
        id: notificationId,
        deliveryRevision: notification.deliveryRevision,
      });
      if (
        row.status === 'ACCEPTED' ||
        row.status === 'CANCELLED' ||
        row.status === 'SILENCED' ||
        row.status === 'SKIPPED'
      )
        return null;
      if (row.status === 'RUNNING') {
        // A provider may have accepted an interrupted send. Expired leases require manual
        // investigation rather than an automatic duplicate message.
        if (row.leaseUntil && row.leaseUntil.getTime() <= Date.now()) {
          await tx.notificationDelivery.update({
            where: { id: row.id },
            data: {
              status: 'FAILED',
              lastErrorCode: 'DELIVERY_RESULT_UNKNOWN',
              leaseToken: null,
              leaseUntil: null,
            },
          });
          await tx.notificationDeliveryAttempt.updateMany({
            where: { deliveryId: row.id, status: 'RUNNING' },
            data: {
              status: 'FAILED',
              errorCode: 'DELIVERY_RESULT_UNKNOWN',
              finishedAt: new Date(),
            },
          });
        }
        return null;
      }
      if (row.status === 'FAILED') return null;
      const token = randomUUID(),
        attempt = row.attempts + 1;
      await tx.notificationDelivery.update({
        where: { id: row.id },
        data: {
          status: 'RUNNING',
          attempts: attempt,
          leaseToken: token,
          leaseUntil: new Date(Date.now() + 300000),
          lastErrorCode: null,
        },
      });
      await tx.notificationDeliveryAttempt.create({
        data: { deliveryId: row.id, attempt, status: 'RUNNING' },
      });
      return { id: row.id, token, attempt };
    });
  }
  finish(
    lease: DeliveryLease,
    result: { delivered: boolean; skipped?: string },
    failed = false,
    failureCode:
      | 'SMTP_DELIVERY_FAILED'
      | 'DELIVERY_RESULT_UNKNOWN' = 'SMTP_DELIVERY_FAILED',
  ) {
    const code = failed
      ? failureCode
      : result.skipped && skipCodes.has(result.skipped)
        ? result.skipped
        : null;
    const status = failed
      ? 'FAILED'
      : result.delivered
        ? 'ACCEPTED'
        : code === 'silenced'
          ? 'SILENCED'
          : code === 'accessRevoked' || code === 'superseded'
            ? 'CANCELLED'
            : 'SKIPPED';
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.notificationDelivery.updateMany({
        where: { id: lease.id, leaseToken: lease.token, status: 'RUNNING' },
        data: {
          status,
          lastErrorCode: code,
          leaseToken: null,
          leaseUntil: null,
        },
      });
      if (changed.count !== 1)
        throw new Error('NOTIFICATION_DELIVERY_LEASE_LOST');
      await tx.notificationDeliveryAttempt.update({
        where: {
          deliveryId_attempt: { deliveryId: lease.id, attempt: lease.attempt },
        },
        data: { status, errorCode: code, finishedAt: new Date() },
      });
    });
  }
}
