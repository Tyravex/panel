import type { DatabaseWorkspaceService } from './database-workspace.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { writeFile } from 'node:fs/promises';
import type { DatabaseRecord } from '../database-records';
import {
  publicBackup,
  publicTask,
  type DatabaseBackupRecord,
  type DatabaseTaskRecord,
  type AccessDb,
} from './database-workspace.contract';

export async function view(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  admin: boolean,
) {
  const { record } = await context.access(
    actor,
    service,
    id,
    'service:databases:backups:view',
    admin,
  );
  if (!(await context.ready()))
    return {
      state: 'migration-required',
      backups: [],
      operations: [],
      schedule: null,
      capabilities: { browse: true, backup: false, restore: false },
      limits: {
        manualLimit: 5,
        automaticLimit: 7,
        maxBytes: 1073741824,
        usedBytes: '0',
      },
    };
  const [backups, operations, schedules, capabilities, limits] =
    await Promise.all([
      context.db.$queryRaw<
        DatabaseBackupRecord[]
      >`SELECT * FROM "ServiceDatabaseBackup" WHERE "databaseId"=${id} ORDER BY "createdAt" DESC LIMIT 200`,
      context.db.$queryRaw<
        DatabaseTaskRecord[]
      >`SELECT * FROM "ServiceDatabaseOperation" WHERE "databaseId"=${id} ORDER BY "createdAt" DESC LIMIT 50`,
      context.db.$queryRaw<
        Array<{
          enabled: boolean;
          hour: number;
          minute: number;
          keep: number;
          maxBytes: bigint;
          userId: string;
          nextAt: Date | null;
        }>
      >`SELECT * FROM "ServiceDatabaseBackupSchedule" WHERE "databaseId"=${id}`,
      context.tools.available(record.engine),
      context.limits(service),
    ]);
  await context.access(
    actor,
    service,
    id,
    'service:databases:backups:view',
    admin,
  );
  const schedule = schedules[0];
  return {
    state: 'ready',
    backups: backups.map(publicBackup),
    operations: operations.map(publicTask),
    schedule: schedule
      ? {
          enabled: schedule.enabled,
          hour: schedule.hour,
          minute: schedule.minute,
          keep: schedule.keep,
          userId: schedule.userId,
          maxBytes: Number(schedule.maxBytes),
          nextAt: schedule.nextAt?.toISOString() ?? null,
        }
      : null,
    capabilities: {
      browse: true,
      ...capabilities,
      ...(!capabilities.backup ? { reason: 'DATABASE_TOOL_UNAVAILABLE' } : {}),
    },
    limits,
  };
}

export async function backup(
  context: DatabaseWorkspaceService,
  id: string,
  backupId: string,
  db: AccessDb = context.db,
) {
  const [backup] = await db.$queryRaw<
    DatabaseBackupRecord[]
  >`SELECT * FROM "ServiceDatabaseBackup" WHERE "id"=${backupId} AND "databaseId"=${id}`;
  if (!backup) throw new NotFoundException('DATABASE_BACKUP_NOT_FOUND');
  return backup;
}

export async function upload(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  admin: boolean,
  file: Buffer,
) {
  await context.requireReady();
  const { record } = await context.access(
    actor,
    service,
    id,
    'service:databases:import',
    admin,
  );
  if (!file?.length || file.length > 32 * 1024 ** 2)
    throw new BadRequestException('DATABASE_IMPORT_LIMIT');
  if (
    (record.engine === 'postgresql' &&
      file.subarray(0, 5).toString('ascii') !== 'PGDMP') ||
    (record.engine === 'mongodb' && (file[0] !== 0x1f || file[1] !== 0x8b)) ||
    (['mysql', 'mariadb'].includes(record.engine) && file.includes(0))
  )
    throw new BadRequestException('DATABASE_ARCHIVE_INVALID');
  const temporary = await context.archives.temporary();
  try {
    await writeFile(temporary, file, { mode: 0o600 });
    return await context.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${service} FOR UPDATE`;
        const current = await context.access(
          actor,
          service,
          id,
          'service:databases:import',
          admin,
          tx,
        );
        if (current.record.status !== 'ACTIVE')
          throw new ConflictException('DATABASE_OPERATION_ACTIVE');
        const [active] = await tx.$queryRaw<
          Array<{ count: number }>
        >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "serviceId"=${service} AND "status" IN ('QUEUED','RUNNING','UNKNOWN')`;
        if (active.count)
          throw new ConflictException('DATABASE_OPERATION_ACTIVE');
        const saved = await context.save(
          current.record,
          temporary,
          'upload',
          tx,
        );
        await context.audit(
          tx,
          actor,
          service,
          id,
          'SERVICE_DATABASE_IMPORT_UPLOADED',
        );
        return publicBackup(saved);
      },
      { timeout: 60000 },
    );
  } finally {
    await context.archives.removeTemporary(temporary);
  }
}

export async function save(
  context: DatabaseWorkspaceService,
  record: DatabaseRecord,
  file: string,
  origin: string,
  db: AccessDb = context.db,
) {
  const limits = await context.limits(record.serviceId, db);
  const [count] = await db.$queryRaw<
    Array<{ count: number }>
  >`SELECT count(*)::int AS count FROM "ServiceDatabaseBackup" WHERE "databaseId"=${record.id} AND "origin"<>'scheduled'`;
  if (origin !== 'scheduled' && count.count >= limits.manualLimit)
    throw new ConflictException('DATABASE_BACKUP_LIMIT');
  const saved = await context.archives.save(record.id, file);
  try {
    if (Number(limits.usedBytes) + saved.bytes > limits.maxBytes)
      throw new ConflictException('DATABASE_STORAGE_LIMIT');
    const format =
      record.engine === 'postgresql'
        ? 'pg-custom'
        : record.engine === 'mongodb'
          ? 'mongo-archive-gzip'
          : 'sql';
    await db.$executeRaw`INSERT INTO "ServiceDatabaseBackup" ("id","databaseId","engine","format","origin","bytes","sha256","metadataEncrypted") VALUES (${saved.id},${record.id},${record.engine},${format},${origin},${saved.bytes},${saved.sha256},${saved.metadataEncrypted})`;
    return context.backup(record.id, saved.id, db);
  } catch (error) {
    await context.archives.remove(saved.id);
    throw error;
  }
}

export async function download(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  backupId: string,
  admin: boolean,
) {
  await context.requireReady();
  await context.access(
    actor,
    service,
    id,
    'service:databases:backups:download',
    admin,
  );
  const backup = await context.backup(id, backupId);
  const file = await context.archives.verified(id, backup);
  try {
    await context.access(
      actor,
      service,
      id,
      'service:databases:backups:download',
      admin,
    );
    await context.audit(
      context.db,
      actor,
      service,
      id,
      'SERVICE_DATABASE_BACKUP_DOWNLOADED',
    );
    return { file, backup };
  } catch (error) {
    await context.archives.removeTemporary(file);
    throw error;
  }
}

export async function removeBackup(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  backupId: string,
  admin: boolean,
) {
  await context.requireReady();
  await context.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${service} FOR UPDATE`;
    await context.access(
      actor,
      service,
      id,
      'service:databases:backups:delete',
      admin,
      tx,
    );
    const [active] = await tx.$queryRaw<
      Array<{ count: number }>
    >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "serviceId"=${service} AND "status" IN ('QUEUED','RUNNING','UNKNOWN')`;
    if (active.count) throw new ConflictException('DATABASE_OPERATION_ACTIVE');
    await context.backup(id, backupId, tx);
    // Remove only this server-generated identifier, keeping its row until storage deletion succeeds.
    await context.archives.remove(backupId);
    await tx.$executeRaw`DELETE FROM "ServiceDatabaseBackup" WHERE "id"=${backupId} AND "databaseId"=${id}`;
    await context.audit(
      tx,
      actor,
      service,
      id,
      'SERVICE_DATABASE_BACKUP_DELETED',
    );
  });
  return { removed: true };
}
