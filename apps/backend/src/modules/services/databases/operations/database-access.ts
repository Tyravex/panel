import type { DatabaseWorkspaceService } from './database-workspace.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { resolveServiceAccess } from '../../access/service-access.service';
import { assertDeferredServiceActor } from '../../access/deferred-actor.policy';
import { decryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import type { DatabaseRecord, DatabaseUserRecord } from '../database-records';
import type { DatabaseTenant } from '../browser/database-browser';
import type { AccessDb } from './database-workspace.contract';

export async function ready(context: DatabaseWorkspaceService) {
  const [row] = await context.db.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceDatabaseOperation"') IS NOT NULL AND to_regclass('public."ServiceDatabaseBackupPolicy"') IS NOT NULL AND to_regclass('public."ServiceDatabaseBackup"') IS NOT NULL AND to_regclass('public."ServiceDatabaseBackupSchedule"') IS NOT NULL AS ready`;
  return row?.ready === true;
}

export async function access(
  context: DatabaseWorkspaceService,
  actorId: number,
  serviceId: string,
  databaseId: string,
  permission: string,
  administrative: boolean,
  db: AccessDb = context.db,
) {
  await assertDeferredServiceActor(
    db,
    actorId,
    administrative ? ['service:manage:any'] : [],
  );
  const access = await resolveServiceAccess(
    db,
    actorId,
    serviceId,
    ['service:databases:view', permission],
    administrative,
  );
  const [record] = await db.$queryRaw<
    DatabaseRecord[]
  >`SELECT * FROM "ServiceDatabase" WHERE "id"=${databaseId} AND "serviceId"=${serviceId}`;
  if (!record) throw new NotFoundException('SERVICE_DATABASE_NOT_FOUND');
  return { record, access };
}

export async function requireReady(context: DatabaseWorkspaceService) {
  if (!(await context.ready()))
    throw new ConflictException('DATABASE_WORKSPACE_MIGRATION_REQUIRED');
}

export async function tenant(
  context: DatabaseWorkspaceService,
  record: DatabaseRecord,
  userId: string,
  write = false,
): Promise<DatabaseTenant> {
  if (record.status !== 'ACTIVE')
    throw new ConflictException('DATABASE_OPERATION_ACTIVE');
  const [user] = await context.db.$queryRaw<
    DatabaseUserRecord[]
  >`SELECT * FROM "ServiceDatabaseUser" WHERE "id"=${userId} AND "databaseId"=${record.id} AND "status"='ACTIVE'`;
  if (!user || (write && user.grant !== 'admin'))
    throw new ConflictException('DATABASE_ACCOUNT_REQUIRED');
  const host = context.hosts.connection(await context.hosts.get(record.hostId));
  const values = decryptServiceEnvironment(
    `database-user:${record.serviceId}:${user.id}`,
    user.credentialsEncrypted,
  );
  return {
    ...host,
    username: user.username,
    password: values.password,
    authDatabase: record.databaseName,
    database: record.databaseName,
  };
}

export async function limits(
  context: DatabaseWorkspaceService,
  serviceId: string,
  db: AccessDb = context.db,
) {
  const [policy] = await db.$queryRaw<
    Array<{ manualLimit: number; automaticLimit: number; maxBytes: bigint }>
  >`SELECT * FROM "ServiceDatabaseBackupPolicy" WHERE "serviceId"=${serviceId}`;
  const [usage] = await db.$queryRaw<
    Array<{ bytes: bigint }>
  >`SELECT COALESCE(sum(b."bytes"),0)::bigint AS bytes FROM "ServiceDatabaseBackup" b JOIN "ServiceDatabase" d ON d."id"=b."databaseId" WHERE d."serviceId"=${serviceId}`;
  return {
    manualLimit: policy?.manualLimit ?? 5,
    automaticLimit: policy?.automaticLimit ?? 7,
    maxBytes: Number(policy?.maxBytes ?? 1073741824n),
    usedBytes: String(usage.bytes),
  };
}

export async function audit(
  context: DatabaseWorkspaceService,
  db: Pick<AccessDb, 'adminAuditLog'>,
  actorId: number,
  serviceId: string,
  databaseId: string,
  action: string,
  operationId?: string,
) {
  await db.adminAuditLog.create({
    data: {
      actorId,
      action,
      targetType: 'SERVICE',
      targetId: serviceId,
      metadata: { databaseId, operationId: operationId ?? null },
    },
  });
}
