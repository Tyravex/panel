import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
export type AccessDb = Prisma.TransactionClient | PrismaService;
import { BadRequestException } from '@nestjs/common';
import type { DatabaseTaskKind } from '@shared/types';

export const taskPermissions: Record<DatabaseTaskKind, string> = {
  BACKUP: 'service:databases:backups:create',
  EXPORT: 'service:databases:export',
  RESTORE: 'service:databases:backups:restore',
  IMPORT: 'service:databases:import',
  CLONE: 'service:databases:backups:restore',
};
export function exactInput(value: unknown, keys: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new BadRequestException('DATABASE_INPUT_INVALID');
  return value as Record<string, unknown>;
}
export function text(value: unknown, max = 100) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > max ||
    Array.from(value).some((char) => char.charCodeAt(0) < 32)
  )
    throw new BadRequestException('DATABASE_INPUT_INVALID');
  return value;
}
export function integer(value: unknown, min: number, max: number) {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    throw new BadRequestException('DATABASE_INPUT_INVALID');
  return value;
}
export function nextDatabaseBackup(
  hour: number,
  minute: number,
  now = new Date(),
) {
  const next = new Date(now);
  next.setUTCHours(hour, minute, 0, 0);
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
  return next;
}
export interface DatabaseTaskRecord {
  id: string;
  databaseId: string;
  serviceId: string;
  actorId: number;
  administrative: boolean;
  ownerId: number;
  kind: DatabaseTaskKind;
  status: string;
  phase: string;
  input: {
    userId: string;
    backupId?: string;
    origin?: string;
    keep?: number;
    name?: string;
    hostId?: string;
    destinationId?: string;
    destinationUserId?: string;
  };
  bytes: bigint;
  createdAt: Date;
  finishedAt: Date | null;
  errorCode: string | null;
}
export interface DatabaseBackupRecord {
  id: string;
  databaseId: string;
  engine: string;
  format: string;
  origin: string;
  bytes: bigint;
  sha256: string;
  metadataEncrypted: string;
  createdAt: Date;
}
export const publicTask = (row: DatabaseTaskRecord) => ({
  id: row.id,
  kind: row.kind,
  status: row.status,
  phase: row.phase,
  bytes: String(row.bytes),
  errorCode: row.errorCode,
  createdAt: row.createdAt.toISOString(),
  finishedAt: row.finishedAt?.toISOString() ?? null,
  ...(row.input.destinationId
    ? { destinationId: row.input.destinationId }
    : {}),
});
export const publicBackup = (row: DatabaseBackupRecord) => ({
  id: row.id,
  engine: row.engine,
  format: row.format,
  origin: row.origin,
  bytes: String(row.bytes),
  sha256: row.sha256,
  createdAt: row.createdAt.toISOString(),
});
