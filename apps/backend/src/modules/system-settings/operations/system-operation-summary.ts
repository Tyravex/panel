import type { Prisma } from '@prisma/client';
import {
  SYSTEM_OPERATION_STATUSES,
  type SystemTaskSummary,
} from '@shared/types';
import { safeSystemTaskError } from './system-task-errors';
import { backupSource } from '../backups/backup-retention';

export const systemOperationSummarySelect = {
  id: true,
  kind: true,
  status: true,
  result: true,
  errorCode: true,
  createdAt: true,
  finishedAt: true,
  dedupeKey: true,
} satisfies Prisma.SystemTaskSelect;
type SelectedTask = Prisma.SystemTaskGetPayload<{
  select: typeof systemOperationSummarySelect;
}>;

export function toSystemOperationSummary(
  row: SelectedTask & { payload?: unknown },
): SystemTaskSummary {
  const result: NonNullable<SystemTaskSummary['result']> = {};
  const raw =
    row.result && typeof row.result === 'object' && !Array.isArray(row.result)
      ? row.result
      : {};
  if (
    typeof raw.bytes === 'number' &&
    Number.isSafeInteger(raw.bytes) &&
    raw.bytes >= 0
  )
    result.bytes = raw.bytes;
  if (typeof raw.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(raw.sha256))
    result.sha256 = raw.sha256;
  for (const key of ['deleted', 'verified', 'delivered'] as const)
    if (typeof raw[key] === 'boolean') result[key] = raw[key];
  return {
    id: row.id,
    kind: row.kind,
    status:
      SYSTEM_OPERATION_STATUSES.find((value) => value === row.status) ??
      'FAILED',
    result: Object.keys(result).length ? result : null,
    errorCode:
      row.errorCode === null ? null : safeSystemTaskError(row.errorCode),
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    ...(row.kind === 'PANEL_BACKUP'
      ? {
          source: backupSource(row),
        }
      : {}),
  };
}
