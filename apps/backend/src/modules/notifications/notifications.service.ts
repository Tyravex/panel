import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma, type Notification } from '@prisma/client';
import {
  canReadAdministrativeNotifications,
  normalizeNotificationMetadata,
  normalizeNotificationPreferences,
  notificationEventEnabled,
  notificationChannelEnabled,
  type NotificationCreateOptions,
  type NotificationMetadata,
  type ResolvedNotificationPreferences,
} from '@shared/types';
import type { NotificationHistoryDto } from './notification-history.dto';
import { NotificationPreferencesService } from './notification-preferences.service';
import {
  notificationAudienceWhere,
  notificationReadable,
  notificationClientPayload,
} from './notification-access';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { notificationQueryPolicy } from './access/notification-query-policy';
import { NotificationRecipientAccessService } from './access/notification-recipient-access.service';
import { notificationIncidentProjection } from './incidents/incident-projection';
import { invalidateNotifications } from './realtime/notification-events';
import { guardIncidentDelivery } from './incidents/incident-delivery-guard';
import { renewReadNotification } from './incidents/renew-read-notification';
import {
  NOTIFICATION_EMAIL_DELIVERY,
  type NotificationEmailDeliveryPort,
} from './delivery/notification-email.port';
type StoredNotification = Pick<
  Notification,
  'id' | 'userId' | 'content' | 'createdAt' | 'read'
> &
  Partial<Notification>;

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly preferences?: NotificationPreferencesService,
    @Optional()
    @Inject(NOTIFICATION_EMAIL_DELIVERY)
    private readonly email?: NotificationEmailDeliveryPort,
    @Optional()
    private readonly recipientAccess?: NotificationRecipientAccessService,
  ) {}
  async create(
    userId: number,
    content: string,
    options: NotificationCreateOptions = {},
  ): Promise<StoredNotification> {
    const metadata = normalizeNotificationMetadata({ content, ...options });
    const now = new Date();
    const data = {
      content,
      userId,
      ...(options.isTest
        ? { isTest: true, testChannel: options.testChannel ?? 'panel' }
        : {}),
      ...metadata,
      lastOccurredAt: now,
      relatedNotificationId: options.relatedNotificationId ?? null,
      resolvedAt: options.resolvedAt ?? null,
      ...(options.sourceRevision !== undefined
        ? { sourceRevision: options.sourceRevision }
        : {}),
      ...(options.incidentId
        ? {
            incidentId: options.incidentId,
            sourceRevision: options.sourceRevision,
          }
        : {}),
    };
    if (
      (options.testChannel !== undefined &&
        (!options.isTest ||
          !['panel', 'toast', 'sound', 'email', 'discord'].includes(
            options.testChannel,
          ))) ||
      (options.isTest &&
        (options.incidentId || options.dedupeBehavior === 'incident')) ||
      ((options.dedupeBehavior === 'incident' ||
        options.dedupeBehavior === 'event') &&
        (!options.dedupeKey ||
          (options.dedupeBehavior === 'incident' && !options.incidentId) ||
          !Number.isSafeInteger(options.sourceRevision) ||
          Number(options.sourceRevision) < 1 ||
          Number(options.sourceRevision) > 2147483647)) ||
      (options.dedupeKey !== undefined &&
        (options.dedupeKey.length > 200 || !options.dedupeKey.length)) ||
      (options.dedupeWindowMs !== undefined &&
        (!Number.isSafeInteger(options.dedupeWindowMs) ||
          options.dedupeWindowMs < 1000 ||
          options.dedupeWindowMs > 86400000))
    )
      throw new BadRequestException('INVALID_NOTIFICATION_DEDUPE');
    if (!options.dedupeKey && !this.email) {
      const saved = await this.prisma.notification.create({ data });
      invalidateNotifications({ userId });
      return saved;
    }
    const saved = await this.prisma.$transaction(async (tx) => {
      if (!options.dedupeKey) {
        const notification = await tx.notification.create({ data });
        await this.email?.enqueue(notification, tx);
        return notification;
      }
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847203, hashtext(${`${userId}:${options.dedupeKey}`}))::text`;
      await guardIncidentDelivery(tx, options, metadata.severity === 'success');
      const observedAt = new Date();
      let previous = await tx.notification.findFirst({
        where: {
          userId,
          dedupeKey: options.dedupeKey,
          resolvedAt: null,
          supersededById: null,
          ...(!['incident', 'event'].includes(options.dedupeBehavior ?? '')
            ? {
                lastOccurredAt: {
                  gte: new Date(
                    observedAt.getTime() - (options.dedupeWindowMs ?? 60000),
                  ),
                },
              }
            : {}),
        },
        orderBy: { id: 'desc' },
      });
      if (previous) {
        // Read/unread actions do not take the producer advisory lock. Lock and re-read
        // the selected row so a concurrent read receipt decides whether to renew it.
        await tx.$queryRaw`SELECT id FROM "Notification" WHERE id=${previous.id} FOR UPDATE`;
        previous = await tx.notification.findUnique({
          where: { id: previous.id },
        });
      }
      // Replaying the same source revision is not another reminder, even if it was read.
      if (
        previous &&
        ['incident', 'event'].includes(options.dedupeBehavior ?? '') &&
        (previous.sourceRevision ?? 0) >= options.sourceRevision!
      )
        return previous;
      // Serialization may reorder concurrent arrivals; the displayed occurrence time must not regress.
      data.lastOccurredAt = new Date(
        Math.max(observedAt.getTime(), previous?.lastOccurredAt.getTime() ?? 0),
      );
      if (previous?.read && ['error', 'critical'].includes(metadata.severity)) {
        const renewed = await renewReadNotification(tx, previous.id, {
          ...data,
          dedupeKey: options.dedupeKey,
        });
        await this.email?.enqueue(renewed, tx);
        return renewed;
      }
      const notification = await (previous
        ? tx.notification.update({
            where: { id: previous.id },
            data: {
              ...data,
              ...(options.dedupeBehavior === 'incident'
                ? {
                    reminderCount: { increment: 1 },
                    deliveryRevision: { increment: 1 },
                    ...([
                      'info',
                      'success',
                      'warning',
                      'error',
                      'critical',
                    ].indexOf(metadata.severity) >
                    ['info', 'success', 'warning', 'error', 'critical'].indexOf(
                      previous.severity,
                    )
                      ? { read: false, occurrences: { increment: 1 } }
                      : {}),
                  }
                : {
                    occurrences: { increment: 1 },
                    deliveryRevision: { increment: 1 },
                    read: false,
                  }),
            },
          })
        : tx.notification.create({
            data: { ...data, dedupeKey: options.dedupeKey },
          }));
      await this.email?.enqueue(notification, tx);
      return notification;
    });
    invalidateNotifications({ userId });
    return saved;
  }
  private async accessible(
    userId: number,
    record: unknown,
    permissions: readonly string[],
    cache = new Map<string, boolean>(),
  ) {
    if (!notificationReadable(record, permissions)) return false;
    const metadata = normalizeNotificationMetadata(record);
    if (metadata.resourceType === 'SERVICE' && metadata.resourceId) {
      const cached = cache.get(metadata.resourceId);
      if (cached !== undefined) return cached;
      if (
        metadata.audience === 'ADMIN' &&
        permissions.includes('service:read:any')
      )
        return true;
      try {
        await resolveServiceAccess(
          this.prisma,
          userId,
          metadata.resourceId,
          'service:view',
        );
        cache.set(metadata.resourceId, true);
      } catch {
        cache.set(metadata.resourceId, false);
        return false;
      }
    }
    return true;
  }
  private async delivery(
    userId: number,
    metadata: NotificationMetadata,
    cache: Map<string, Promise<ResolvedNotificationPreferences>>,
  ) {
    const key =
      metadata.audience === 'ADMIN'
        ? 'administrative'
        : metadata.resourceType === 'SERVICE' && metadata.resourceId
          ? metadata.resourceId
          : 'account';
    let request = cache.get(key);
    if (!request) {
      request = this.preferences
        ? metadata.audience === 'ADMIN'
          ? this.preferences.get(userId, 'ADMIN')
          : metadata.resourceType === 'SERVICE' && metadata.resourceId
            ? this.preferences
                .resolveForService(userId, metadata.resourceId)
                .then((value) => value.resolved)
            : this.preferences.get(userId)
        : Promise.resolve(normalizeNotificationPreferences(null));
      cache.set(key, request);
    }
    const prefs = await request;
    const enabled = notificationEventEnabled(prefs, metadata);
    const policy = await this.preferences?.deliveryPolicy?.(metadata, prefs);
    return {
      panel:
        policy?.channels.panel ??
        (enabled && notificationChannelEnabled(prefs, metadata, 'panel')),
      toast:
        policy?.channels.toast ??
        (enabled && notificationChannelEnabled(prefs, metadata, 'toast')),
      sound:
        policy?.channels.sound ??
        (enabled && notificationChannelEnabled(prefs, metadata, 'sound')),
      options: {
        hideContent: prefs.hideContent,
        hideServiceName: prefs.hideServiceName,
        hideTechnicalDetails: prefs.hideTechnicalDetails,
        sound: prefs.sound,
        quietHours: prefs.quietHours,
      },
    };
  }
  async findForUser(
    userId: number,
    permissions: readonly string[] = [],
    audience?: string,
  ) {
    if (
      audience === 'admin' &&
      !canReadAdministrativeNotifications(permissions)
    )
      throw new ForbiddenException('NOTIFICATION_AUDIENCE_FORBIDDEN');
    const recipientScope = await this.recipientAccess?.resolve(
      userId,
      permissions,
    );
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        supersededById: null,
        ...notificationAudienceWhere(permissions),
        ...(audience && audience !== 'all'
          ? {
              AND: [
                { audience: audience === 'admin' ? 'ADMIN' : 'PERSONAL' },
                ...(recipientScope ? [recipientScope.where] : []),
              ],
            }
          : recipientScope
            ? { AND: [recipientScope.where] }
            : {}),
      },
      orderBy: [{ lastOccurredAt: 'desc' }, { id: 'desc' }],
      include: { incident: notificationIncidentProjection },
      take: 200,
    });
    const result: unknown[] = [];
    const accessCache = new Map<string, boolean>();
    const preferenceCache = new Map<
      string,
      Promise<ResolvedNotificationPreferences>
    >();
    if (this.preferences) {
      const resolved = await this.preferences.resolveMany(
        userId,
        rows.flatMap((row) => {
          const metadata = normalizeNotificationMetadata(row);
          return metadata.resourceType === 'SERVICE' && metadata.resourceId
            ? [metadata.resourceId]
            : [];
        }),
      );
      for (const [key, value] of resolved)
        preferenceCache.set(key, Promise.resolve(value));
    }
    for (const row of rows)
      if (await this.accessible(userId, row, permissions, accessCache)) {
        const metadata = normalizeNotificationMetadata(row);
        if (
          audience &&
          audience !== 'all' &&
          metadata.audience !== (audience === 'admin' ? 'ADMIN' : 'PERSONAL')
        )
          continue;
        result.push({
          ...notificationClientPayload(row),
          ...metadata,
          delivery: await this.delivery(userId, metadata, preferenceCache),
        });
      }
    return result;
  }
  async history(
    userId: number,
    query: NotificationHistoryDto,
    permissions: readonly string[] = [],
  ) {
    if (
      query.audience === 'admin' &&
      !canReadAdministrativeNotifications(permissions)
    )
      throw new ForbiddenException('NOTIFICATION_AUDIENCE_FORBIDDEN');
    if (query.from && query.to && Date.parse(query.from) > Date.parse(query.to))
      throw new BadRequestException('INVALID_NOTIFICATION_DATE_RANGE');
    const conditions: Prisma.NotificationWhereInput[] = [
      { userId },
      notificationAudienceWhere(permissions),
    ];
    const recipientScope = await this.recipientAccess?.resolve(
      userId,
      permissions,
    );
    if (recipientScope) conditions.push(recipientScope.where);
    if (query.audience && query.audience !== 'all')
      conditions.push({
        audience: query.audience === 'admin' ? 'ADMIN' : 'PERSONAL',
      });
    if (query.category) conditions.push({ category: query.category });
    if (query.unread === 'true')
      conditions.push({ read: false, supersededById: null });
    if (query.resourceType)
      conditions.push({ resourceType: query.resourceType });
    if (query.resourceId ?? query.serviceId)
      conditions.push({ resourceId: query.resourceId ?? query.serviceId });
    if (query.from || query.to)
      conditions.push({
        createdAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    if (query.cursor) conditions.push({ id: { lt: query.cursor } });
    if (query.q?.trim())
      conditions.push({
        OR: ['content', 'resourceName', 'resourceId', 'eventKey'].map(
          (field) => ({
            [field]: { contains: query.q!.trim(), mode: 'insensitive' },
          }),
        ),
      });
    if (query.status === 'unread') conditions.push({ read: false });
    const severity =
      query.severity ??
      (['success', 'warning', 'error', 'critical', 'info'].includes(
        query.status ?? '',
      )
        ? query.status
        : undefined);
    if (severity) conditions.push({ severity });
    if (!severity && query.status === 'important')
      conditions.push({
        severity: { in: ['error', 'critical'] },
        isTest: false,
      });
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const rows = await this.prisma.notification.findMany({
      where: { AND: conditions },
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: { incident: notificationIncidentProjection },
    });
    const items: unknown[] = [];
    const accessCache = new Map<string, boolean>();
    for (const row of rows.slice(0, limit))
      if (await this.accessible(userId, row, permissions, accessCache))
        items.push({
          ...notificationClientPayload(row),
          ...normalizeNotificationMetadata(row),
        });
    // History retains muted successes and security events; delivery choices never erase evidence.
    return {
      items,
      nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    };
  }
  async markAllAsRead(userId: number, permissions?: readonly string[]) {
    if (!Number.isSafeInteger(userId) || userId <= 0) return { count: 0 };
    const scope = await this.recipientAccess?.resolve(
      userId,
      permissions ?? [],
    );
    const count = await this.prisma.$executeRaw(
      Prisma.sql`UPDATE "Notification" n SET "read" = TRUE WHERE n."read" = FALSE AND ${notificationQueryPolicy(userId, permissions)} AND ${scope?.sql ?? Prisma.sql`TRUE`}`,
    );
    invalidateNotifications({ userId });
    return { count };
  }
  async markAsRead(
    id: number,
    userId: number,
    permissions?: readonly string[],
  ) {
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647 ||
      !Number.isSafeInteger(userId) ||
      userId <= 0
    )
      return null;
    const scope = await this.recipientAccess?.resolve(
      userId,
      permissions ?? [],
    );
    const count = await this.prisma.$executeRaw(
      Prisma.sql`UPDATE "Notification" n SET "read" = TRUE WHERE n.id = ${id} AND ${notificationQueryPolicy(userId, permissions)} AND ${scope?.sql ?? Prisma.sql`TRUE`}`,
    );
    invalidateNotifications({ userId });
    return count === 1;
  }
  async markBatch(
    userId: number,
    input: unknown,
    permissions: readonly string[] = [],
    read = true,
  ) {
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).length !== 1
    )
      throw new BadRequestException('INVALID_NOTIFICATION_BATCH');
    const items = (input as { items?: unknown }).items;
    if (
      !Array.isArray(items) ||
      items.length > 200 ||
      items.length === 0 ||
      items.some(
        (item: unknown) =>
          !item ||
          typeof item !== 'object' ||
          Array.isArray(item) ||
          Object.keys(item).length !== 2 ||
          !Number.isSafeInteger((item as { id: number }).id) ||
          (item as { id: number }).id < 1 ||
          (item as { id: number }).id > 2147483647 ||
          !Number.isSafeInteger(
            (item as { occurrences: number }).occurrences,
          ) ||
          (item as { occurrences: number }).occurrences < 1 ||
          (item as { occurrences: number }).occurrences > 2147483647,
      )
    )
      throw new BadRequestException('INVALID_NOTIFICATION_BATCH');
    const wanted = items as { id: number; occurrences: number }[];
    const scope = await this.recipientAccess?.resolve(userId, permissions);
    const rows = await this.prisma.notification.findMany({
      where: {
        AND: [
          { userId },
          notificationAudienceWhere(permissions),
          { OR: wanted },
          ...(scope ? [scope.where] : []),
        ],
      },
      take: 200,
    });
    const accepted: { id: number; occurrences: number }[] = [];
    const accessCache = new Map<string, boolean>();
    for (const row of rows)
      if (await this.accessible(userId, row, permissions, accessCache))
        accepted.push({ id: row.id, occurrences: row.occurrences });
    if (!accepted.length) return { count: 0, ids: [] };
    const result = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.notification.updateManyAndReturn({
        where: {
          AND: [
            { userId },
            notificationAudienceWhere(permissions),
            { OR: accepted },
            ...(scope ? [scope.where] : []),
          ],
        },
        data: { read },
        select: { id: true },
      });
      const ids = saved.map((row) => row.id);
      return { count: ids.length, ids };
    });
    invalidateNotifications({ userId });
    return result;
  }
}
