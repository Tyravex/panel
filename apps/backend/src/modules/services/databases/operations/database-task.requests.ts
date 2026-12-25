import type { DatabaseWorkspaceService } from './database-workspace.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DatabaseTaskKind } from '@shared/types';
import { DatabaseBrowser } from '../browser/database-browser';
import {
  exactInput,
  integer,
  taskPermissions,
  text,
} from './database-workspace.contract';
import { assertSoftwareIdle } from '../../software/operations/software-reservation';

export async function browse(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  admin: boolean,
  input: unknown,
) {
  const body = exactInput(input, [
    'userId',
    'schema',
    'name',
    'page',
    'search',
  ]);
  const { record } = await context.access(
    actor,
    service,
    id,
    'service:databases:data:view',
    admin,
  );
  const release = context.admission.enter(`browse:${actor}`);
  try {
    const target = await context.tenant(record, text(body.userId));
    const browser = new DatabaseBrowser();
    let result: unknown;
    try {
      result =
        body.name === undefined
          ? await browser.objects(target)
          : await browser.rows(
              target,
              text(body.schema, 255),
              text(body.name, 255),
              integer(body.page ?? 0, 0, 1000),
              body.search === undefined || body.search === ''
                ? ''
                : text(body.search, 100),
            );
    } catch (error) {
      throw new ConflictException(
        error instanceof Error && error.message === 'DATABASE_RESULT_TOO_LARGE'
          ? error.message
          : 'DATABASE_BROWSE_FAILED',
      );
    }
    await context.access(
      actor,
      service,
      id,
      'service:databases:data:view',
      admin,
    );
    return result;
  } finally {
    release();
  }
}

export async function enqueue(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  admin: boolean,
  kind: DatabaseTaskKind,
  input: unknown,
  scheduled = false,
) {
  await context.requireReady();
  const body = exactInput(input, [
    'userId',
    'backupId',
    'confirmation',
    'origin',
    'keep',
    'name',
    'hostId',
  ]);
  const userId = text(body.userId);
  const { record } = await context.access(
    actor,
    service,
    id,
    taskPermissions[kind],
    admin,
  );
  await context.tenant(record, userId, kind === 'RESTORE' || kind === 'IMPORT');
  if (kind === 'CLONE') {
    await context.access(actor, service, id, 'service:databases:manage', admin);
    const backup = await context.backup(id, text(body.backupId));
    const host = await context.hosts.get(text(body.hostId ?? record.hostId));
    text(body.name);
    if (backup.engine !== record.engine || host.engine !== record.engine)
      throw new BadRequestException('DATABASE_ENGINE_MISMATCH');
    if (backup.origin === 'upload')
      await context.access(
        actor,
        service,
        id,
        'service:databases:import',
        admin,
      );
  }
  if (kind === 'RESTORE' || kind === 'IMPORT') {
    if (body.confirmation !== record.databaseName)
      throw new BadRequestException('DATABASE_CONFIRMATION_REQUIRED');
    const backup = await context.backup(id, text(body.backupId));
    if (backup.engine !== record.engine)
      throw new BadRequestException('DATABASE_ENGINE_MISMATCH');
  }
  const available = await context.tools.available(record.engine);
  if (
    !available.backup ||
    ((kind === 'RESTORE' || kind === 'IMPORT' || kind === 'CLONE') &&
      !available.restore)
  )
    throw new ConflictException('DATABASE_TOOL_UNAVAILABLE');
  const operationId = randomUUID();
  return context.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${service} FOR UPDATE`;
    await assertSoftwareIdle(tx, service);
    if (
      await tx.job.count({
        where: {
          serviceId: service,
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
      })
    )
      throw new ConflictException('DATABASE_OPERATION_ACTIVE');
    const { access } = await context.access(
      actor,
      service,
      id,
      taskPermissions[kind],
      admin,
      tx,
    );
    if (kind === 'CLONE')
      await context.access(
        actor,
        service,
        id,
        'service:databases:manage',
        admin,
        tx,
      );
    if (access.ownerId === null)
      throw new ConflictException('SERVICE_OWNER_REQUIRED');
    const [active] = await tx.$queryRaw<
      Array<{ count: number }>
    >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "serviceId"=${service} AND "status" IN ('QUEUED','RUNNING','UNKNOWN')`;
    if (active.count) throw new ConflictException('DATABASE_OPERATION_ACTIVE');
    const limits = await context.limits(service, tx);
    const [usage] = await tx.$queryRaw<
      Array<{ count: number }>
    >`SELECT count(*)::int AS count FROM "ServiceDatabaseBackup" WHERE "databaseId"=${id} AND "origin"<>'scheduled'`;
    if (!scheduled && kind !== 'CLONE' && usage.count >= limits.manualLimit)
      throw new ConflictException('DATABASE_BACKUP_LIMIT');
    if (Number(limits.usedBytes) >= limits.maxBytes)
      throw new ConflictException('DATABASE_STORAGE_LIMIT');
    const payload = {
      userId,
      ...(body.backupId ? { backupId: text(body.backupId) } : {}),
      ...(kind === 'CLONE'
        ? { name: text(body.name), hostId: text(body.hostId ?? record.hostId) }
        : {}),
      origin: scheduled
        ? 'scheduled'
        : kind === 'EXPORT'
          ? 'export'
          : kind === 'RESTORE' || kind === 'IMPORT' || kind === 'CLONE'
            ? 'safety'
            : 'manual',
      ...(scheduled
        ? { keep: integer(body.keep, 1, limits.automaticLimit) }
        : {}),
    };
    await tx.$executeRaw`INSERT INTO "ServiceDatabaseOperation" ("id","serviceId","databaseId","actorId","administrative","ownerId","kind","input") VALUES (${operationId},${service},${id},${actor},${admin},${access.ownerId},${kind},${JSON.stringify(payload)}::jsonb)`;
    await context.audit(
      tx,
      actor,
      service,
      id,
      'SERVICE_DATABASE_OPERATION_REQUESTED',
      operationId,
    );
    return { id: operationId };
  });
}
