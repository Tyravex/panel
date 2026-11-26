import type { Prisma } from '@prisma/client';
import type { AuditEntry } from '@shared/types';
import { redactAuditMetadata } from './audit-redaction';

export const auditSelect = {
  id: true,
  actorId: true,
  actor: { select: { id: true, username: true, avatar: true } },
  actorSnapshot: true,
  targetSnapshot: true,
  action: true,
  targetType: true,
  targetId: true,
  metadata: true,
  createdAt: true,
} satisfies Prisma.AdminAuditLogSelect;
type Row = Prisma.AdminAuditLogGetPayload<{ select: typeof auditSelect }>;
type Presentable = Omit<Row, 'actor' | 'metadata'> & {
  actor: AuditEntry['actor'];
  metadata?: unknown;
};
export const auditExportSelect = {
  ...auditSelect,
  metadata: false,
  actor: { select: { id: true, username: true } },
} satisfies Prisma.AdminAuditLogSelect;
export function presentAudit(row: Presentable): AuditEntry {
  const actor =
    row.actorSnapshot &&
    typeof row.actorSnapshot === 'object' &&
    !Array.isArray(row.actorSnapshot)
      ? row.actorSnapshot
      : null;
  const target =
    row.targetSnapshot &&
    typeof row.targetSnapshot === 'object' &&
    !Array.isArray(row.targetSnapshot)
      ? row.targetSnapshot
      : null;
  return {
    ...row,
    actorSnapshot: actor
      ? {
          ...(typeof actor.id === 'number' ? { id: actor.id } : {}),
          ...(typeof actor.username === 'string'
            ? { username: actor.username }
            : {}),
        }
      : null,
    targetSnapshot:
      target && typeof target.name === 'string' ? { name: target.name } : null,
    metadata: redactAuditMetadata(row.metadata ?? null),
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : row.createdAt,
  };
}
