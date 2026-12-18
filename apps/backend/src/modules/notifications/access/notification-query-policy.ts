import { Prisma } from '@prisma/client';
import { ADMIN_NOTIFICATION_EVENT_PERMISSIONS } from '@shared/types';

/** Shared predicate for the Notification alias n; never interpolate caller SQL or identifiers. */
export function notificationQueryPolicy(
  userId: number,
  permissions: readonly string[] = [],
) {
  const allowed = permissions.length
    ? Prisma.join(permissions.map((permission) => Prisma.sql`${permission}`))
    : Prisma.sql`NULL::text`;
  const events = Prisma.join(
    Object.entries(ADMIN_NOTIFICATION_EVENT_PERMISSIONS).map(
      ([event, permission]) => Prisma.sql`WHEN ${event} THEN ${permission}`,
    ),
    ' ',
  );
  return Prisma.sql`
    n."userId" = ${userId}
    AND n."supersededById" IS NULL
    AND (n."audience" = 'PERSONAL' OR (n."audience" = 'ADMIN' AND
      (CASE WHEN n."eventKey" IS NOT NULL THEN CASE n."eventKey" ${events} ELSE 'system:read' END
        WHEN n."resourceType" = 'NODE' THEN 'node:read'
        WHEN n."resourceType" = 'MAIL' THEN 'mail:read'
        WHEN n."resourceType" = 'PANEL_BACKUP' OR n."category" = 'BACKUP' THEN 'backup:read'
        ELSE 'system:read' END) IN (${allowed})))
    AND (n."resourceType" IS DISTINCT FROM 'SERVICE' OR n."resourceId" IS NULL
      OR (n."audience" = 'ADMIN' AND ${permissions.includes('service:read:any')})
      OR EXISTS (SELECT 1 FROM "Service" s WHERE s.id = n."resourceId" AND s."userId" IS NOT NULL AND
        (s."userId" = ${userId} OR EXISTS (SELECT 1 FROM "ServiceMember" m JOIN "User" u ON u.id = m."userId"
          WHERE m."serviceId" = s.id AND m."userId" = ${userId} AND u."isActive" = TRUE AND 'service:view' = ANY(m.permissions)))))
  `;
}
