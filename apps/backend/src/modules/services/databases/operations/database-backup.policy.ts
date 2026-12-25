import type { DatabaseWorkspaceService } from './database-workspace.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  exactInput,
  integer,
  nextDatabaseBackup,
  text,
} from './database-workspace.contract';

export async function schedule(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  admin: boolean,
  input: unknown,
) {
  await context.requireReady();
  const body = exactInput(input, [
    'enabled',
    'hour',
    'minute',
    'keep',
    'userId',
  ]);
  if (typeof body.enabled !== 'boolean')
    throw new BadRequestException('DATABASE_INPUT_INVALID');
  const hour = integer(body.hour, 0, 23),
    minute = integer(body.minute, 0, 59),
    userId = text(body.userId);
  const { record } = await context.access(
    actor,
    service,
    id,
    'service:databases:backups:manage',
    admin,
  );
  const limits = await context.limits(service);
  const keep = integer(body.keep, 1, limits.automaticLimit);
  if (body.enabled) {
    await context.tenant(record, userId);
    if (!(await context.tools.available(record.engine)).backup)
      throw new ConflictException('DATABASE_TOOL_UNAVAILABLE');
  }
  await context.access(
    actor,
    service,
    id,
    'service:databases:backups:manage',
    admin,
  );
  const next = body.enabled ? nextDatabaseBackup(hour, minute) : null;
  await context.db
    .$executeRaw`INSERT INTO "ServiceDatabaseBackupSchedule" ("databaseId","actorId","administrative","enabled","hour","minute","keep","maxBytes","userId","nextAt") VALUES (${id},${actor},${admin},${body.enabled},${hour},${minute},${keep},${limits.maxBytes},${userId},${next}) ON CONFLICT ("databaseId") DO UPDATE SET "actorId"=EXCLUDED."actorId","administrative"=EXCLUDED."administrative","enabled"=EXCLUDED."enabled","hour"=EXCLUDED."hour","minute"=EXCLUDED."minute","keep"=EXCLUDED."keep","maxBytes"=EXCLUDED."maxBytes","userId"=EXCLUDED."userId","nextAt"=EXCLUDED."nextAt","updatedAt"=now()`;
  await context.audit(
    context.db,
    actor,
    service,
    id,
    'SERVICE_DATABASE_SCHEDULE_UPDATED',
  );
  return { saved: true };
}

export async function policy(
  context: DatabaseWorkspaceService,
  actor: number,
  service: string,
  id: string,
  input: unknown,
) {
  await context.requireReady();
  await context.access(actor, service, id, 'service:databases:view', true);
  const body = exactInput(input, ['manualLimit', 'automaticLimit', 'maxBytes']);
  const manual = integer(body.manualLimit, 1, 100),
    automatic = integer(body.automaticLimit, 1, 100),
    max = integer(body.maxBytes, 1048576, 100 * 1024 ** 3);
  await context.db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${service} FOR UPDATE`;
    await context.access(
      actor,
      service,
      id,
      'service:databases:view',
      true,
      tx,
    );
    const limits = await context.limits(service, tx);
    if (max < Number(limits.usedBytes))
      throw new ConflictException('DATABASE_LIMIT_BELOW_USAGE');
    await tx.$executeRaw`INSERT INTO "ServiceDatabaseBackupPolicy" ("serviceId","manualLimit","automaticLimit","maxBytes") VALUES (${service},${manual},${automatic},${max}) ON CONFLICT ("serviceId") DO UPDATE SET "manualLimit"=EXCLUDED."manualLimit","automaticLimit"=EXCLUDED."automaticLimit","maxBytes"=EXCLUDED."maxBytes"`;
    await context.audit(
      tx,
      actor,
      service,
      id,
      'SERVICE_DATABASE_BACKUP_POLICY_UPDATED',
    );
  });
  return { saved: true };
}
