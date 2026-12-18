import type { Prisma } from '@prisma/client';
import {
  ADMIN_NOTIFICATION_PERMISSIONS,
  ADMIN_NOTIFICATION_EVENT_PERMISSIONS,
  canReadNotificationMetadata,
  normalizeNotificationMetadata,
} from '@shared/types';

export function notificationAudienceWhere(
  permissions: readonly string[] = [],
): Prisma.NotificationWhereInput {
  const allowed = ADMIN_NOTIFICATION_PERMISSIONS.filter((permission) =>
    permissions.includes(permission),
  );
  if (!allowed.length) return { audience: 'PERSONAL' };
  const cases: Prisma.NotificationWhereInput[] = [];
  // Keep list filters, aggregate SQL and socket authorization on the same event catalog.
  const eventPermissions: Record<string, string[]> = {};
  for (const [event, permission] of Object.entries(
    ADMIN_NOTIFICATION_EVENT_PERMISSIONS,
  ))
    (eventPermissions[permission] ??= []).push(event);
  for (const permission of allowed)
    if (eventPermissions[permission])
      cases.push({ eventKey: { in: eventPermissions[permission] } });
  if (permissions.includes('system:read'))
    cases.push({
      OR: [
        { eventKey: { notIn: Object.values(eventPermissions).flat() } },
        {
          eventKey: null,
          OR: [
            { resourceType: null },
            { resourceType: { notIn: ['NODE', 'MAIL', 'PANEL_BACKUP'] } },
          ],
          category: { not: 'BACKUP' },
        },
      ],
    });
  if (permissions.includes('node:read'))
    cases.push({ eventKey: null, resourceType: 'NODE' });
  if (permissions.includes('mail:read'))
    cases.push({ eventKey: null, resourceType: 'MAIL' });
  if (permissions.includes('backup:read'))
    cases.push({
      eventKey: null,
      OR: [{ category: 'BACKUP' }, { resourceType: 'PANEL_BACKUP' }],
    });
  return { OR: [{ audience: 'PERSONAL' }, { audience: 'ADMIN', OR: cases }] };
}
export function notificationReadable(
  record: unknown,
  permissions: readonly string[] = [],
) {
  return canReadNotificationMetadata(
    normalizeNotificationMetadata(record),
    permissions,
  );
}

/** Deduplication keys belong to the producer/outbox protocol, never the client payload. */
export function notificationClientPayload(
  record: object,
): Record<string, unknown> {
  const result = { ...record } as Record<string, unknown>;
  delete result.dedupeKey;
  return result;
}
