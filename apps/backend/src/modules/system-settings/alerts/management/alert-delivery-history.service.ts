import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canReadNotificationMetadata,
  normalizeNotificationMetadata,
  NOTIFICATION_SEVERITIES,
  SYSTEM_ALERT_EVENTS,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { notificationAudienceWhere } from '@/modules/notifications/notification-access';
import { randomUUID } from 'node:crypto';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import type { AlertActor } from './alert-management.service';

@Injectable()
export class AlertDeliveryHistoryService {
  constructor(private readonly prisma: PrismaService) {}
  async list(actor: AlertActor, query: Record<string, unknown>) {
    if (
      Object.keys(query).some(
        (key) =>
          ![
            'cursor',
            'status',
            'from',
            'to',
            'event',
            'severity',
            'userId',
          ].includes(key),
      ) ||
      (query.cursor !== undefined &&
        (typeof query.cursor !== 'string' ||
          !/^[a-zA-Z0-9-]{1,100}$/.test(query.cursor))) ||
      (query.status !== undefined &&
        (typeof query.status !== 'string' ||
          ![
            'QUEUED',
            'RUNNING',
            'ACCEPTED',
            'FAILED',
            'SKIPPED',
            'SILENCED',
            'CANCELLED',
          ].includes(query.status)))
    )
      throw new BadRequestException('INVALID_DELIVERY_FILTER');
    if (
      (query.event !== undefined &&
        (typeof query.event !== 'string' ||
          !(SYSTEM_ALERT_EVENTS as readonly string[]).includes(query.event))) ||
      (query.severity !== undefined &&
        (typeof query.severity !== 'string' ||
          !(NOTIFICATION_SEVERITIES as readonly string[]).includes(
            query.severity,
          ))) ||
      (query.userId !== undefined &&
        (typeof query.userId !== 'string' ||
          !/^[1-9][0-9]{0,9}$/.test(query.userId) ||
          Number(query.userId) > 2147483647))
    )
      throw new BadRequestException('INVALID_DELIVERY_FILTER');
    for (const field of ['from', 'to'])
      if (
        query[field] !== undefined &&
        (typeof query[field] !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T/.test(String(query[field])) ||
          !Number.isFinite(Date.parse(String(query[field]))))
      )
        throw new BadRequestException('INVALID_DELIVERY_FILTER');
    const from = typeof query.from === 'string' ? query.from : undefined,
      to = typeof query.to === 'string' ? query.to : undefined,
      status = typeof query.status === 'string' ? query.status : undefined;
    if (from && to && Date.parse(from) > Date.parse(to))
      throw new BadRequestException('INVALID_DELIVERY_FILTER');
    const rows = await this.prisma.notificationDelivery.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
        notification: {
          AND: [
            { audience: 'ADMIN' },
            ...(query.event ? [{ eventKey: String(query.event) }] : []),
            ...(query.severity ? [{ severity: String(query.severity) }] : []),
            ...(query.userId ? [{ userId: Number(query.userId) }] : []),
            notificationAudienceWhere(actor.permissions),
          ],
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 51,
      ...(query.cursor
        ? { cursor: { id: String(query.cursor) }, skip: 1 }
        : {}),
      select: {
        id: true,
        channel: true,
        deliveryRevision: true,
        status: true,
        attempts: true,
        lastErrorCode: true,
        createdAt: true,
        updatedAt: true,
        notification: {
          select: {
            id: true,
            userId: true,
            severity: true,
            category: true,
            eventKey: true,
            resourceId: true,
            resourceName: true,
          },
        },
        history: {
          orderBy: { attempt: 'desc' },
          take: 5,
          select: {
            attempt: true,
            status: true,
            errorCode: true,
            startedAt: true,
            finishedAt: true,
          },
        },
      },
    });
    return {
      items: rows.slice(0, 50),
      nextCursor: rows.length > 50 ? rows[49].id : null,
      limit: 50,
    };
  }
  /** A retry is a new encrypted task; recipient rights, consent and provider state are rechecked at dispatch. */
  async retry(actor: AlertActor, id: string) {
    if (!/^[A-Za-z0-9-]{1,100}$/.test(id))
      throw new BadRequestException('INVALID_DELIVERY_ID');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847225, hashtext(${id}))::text`;
      const delivery = await tx.notificationDelivery.findUnique({
        where: { id },
        include: { notification: true },
      });
      if (
        !delivery ||
        delivery.notification.audience !== 'ADMIN' ||
        !canReadNotificationMetadata(
          normalizeNotificationMetadata(delivery.notification),
          actor.permissions,
        )
      )
        throw new NotFoundException('NOTIFICATION_DELIVERY_UNAVAILABLE');
      const notification = delivery.notification;
      if (
        delivery.channel !== 'email' ||
        delivery.status !== 'FAILED' ||
        delivery.lastErrorCode === 'DELIVERY_RESULT_UNKNOWN' ||
        delivery.attempts >= 5 ||
        notification.deliveryRevision !== delivery.deliveryRevision ||
        notification.supersededById ||
        (notification.resolvedAt && notification.severity !== 'success')
      )
        throw new ConflictException('NOTIFICATION_DELIVERY_RETRY_UNAVAILABLE');
      const taskId = randomUUID();
      await tx.notificationDelivery.update({
        where: { id },
        data: { status: 'QUEUED', lastErrorCode: null },
      });
      await tx.systemTask.create({
        data: {
          id: taskId,
          kind: 'NOTIFICATION_EMAIL',
          actorId: notification.userId,
          dedupeKey: `notification-email:${notification.id}:delivery:${delivery.deliveryRevision}:retry:${delivery.attempts}`,
          encryptedPayload: encryptSecuritySecret(
            JSON.stringify({
              userId: notification.userId,
              notificationId: notification.id,
              occurrences: notification.occurrences,
              deliveryRevision: delivery.deliveryRevision,
            }),
            `system-task:${taskId}`,
          ),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          action: 'NOTIFICATION_DELIVERY_RETRIED',
          targetType: 'NOTIFICATION',
          targetId: String(notification.id),
          metadata: { deliveryId: id, channel: 'email' },
        },
      });
      return { id, status: 'QUEUED' };
    });
  }
}
