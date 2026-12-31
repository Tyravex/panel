import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { resolveServiceAccess } from '../services/access/service-access.service';
type Database = Pick<
  Prisma.TransactionClient,
  '$queryRaw' | '$executeRaw' | 'service' | 'serviceMember' | 'user'
>;
type ScheduleAction = {
  action: string;
  stopForBackup: boolean;
  resumeAfterBackup: boolean;
};
export function schedulePermissions(input: ScheduleAction) {
  return [
    'service:schedules:manage',
    ...(input.action.startsWith('RUST_WIPE_')
      ? [
          'service:files:write',
          'service:files:secrets',
          'service:backups:view',
          'service:backups:create',
          'service:power:stop',
          ...(input.resumeAfterBackup ? ['service:power:start'] : []),
        ]
      : input.action === 'STOP'
        ? ['service:power:stop']
        : input.action === 'RESTART'
          ? ['service:power:restart']
          : [
              'service:backups:view',
              'service:backups:create',
              ...(input.stopForBackup ? ['service:power:stop'] : []),
              ...(input.resumeAfterBackup ? ['service:power:start'] : []),
            ]),
  ];
}
export async function scheduleAuthorsReady(db: Pick<Database, '$queryRaw'>) {
  const rows = await db.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceScheduleAuthor"') IS NOT NULL AND to_regclass('public."ServiceScheduleRunAuthor"') IS NOT NULL AS ready`;
  return rows?.[0]?.ready === true;
}
export async function saveScheduleAuthor(
  db: Database,
  scheduleId: string,
  actorId: number,
  ownerId: number,
) {
  if (!(await scheduleAuthorsReady(db))) {
    if (actorId !== ownerId)
      throw new ConflictException('SERVICE_SCHEDULES_MIGRATION_REQUIRED');
    return;
  }
  await db.$executeRaw`INSERT INTO "ServiceScheduleAuthor" ("scheduleId","actorId") VALUES (${scheduleId},${actorId}) ON CONFLICT ("scheduleId") DO UPDATE SET "actorId"=EXCLUDED."actorId"`;
}
export async function scheduleActor(
  db: Database,
  schedule: { id: string; ownerId: number; serviceId: string } & ScheduleAction,
  verify = true,
) {
  let actorId = schedule.ownerId;
  if (await scheduleAuthorsReady(db)) {
    const [row] = await db.$queryRaw<
      Array<{ actorId: number }>
    >`SELECT "actorId" FROM "ServiceScheduleAuthor" WHERE "scheduleId"=${schedule.id}`;
    actorId = row?.actorId ?? actorId;
  }
  // The worker already checks the legacy owner's identity and active account.
  if (verify && actorId !== schedule.ownerId)
    await assertScheduleActor(db, actorId, schedule.serviceId, schedule);
  return actorId;
}
async function assertScheduleActor(
  db: Database,
  actorId: number,
  serviceId: string,
  input: ScheduleAction,
) {
  const user = await db.user.findFirst({
    where: { id: actorId, isActive: true },
    select: { id: true },
  });
  if (!user) throw new ForbiddenException('SCHEDULE_ACCESS_REVOKED');
  try {
    await resolveServiceAccess(
      db,
      actorId,
      serviceId,
      schedulePermissions(input),
    );
  } catch {
    throw new ForbiddenException('SCHEDULE_ACCESS_REVOKED');
  }
}
export async function saveRunAuthor(
  db: Database,
  runId: string,
  actorId: number,
) {
  if (await scheduleAuthorsReady(db))
    await db.$executeRaw`INSERT INTO "ServiceScheduleRunAuthor" ("runId","actorId") VALUES (${runId},${actorId})`;
}
export async function scheduleRunActor(
  db: Database,
  run: { id: string; ownerId: number; serviceId: string } & ScheduleAction,
) {
  let actorId = run.ownerId;
  if (await scheduleAuthorsReady(db)) {
    const [row] = await db.$queryRaw<
      Array<{ actorId: number }>
    >`SELECT "actorId" FROM "ServiceScheduleRunAuthor" WHERE "runId"=${run.id}`;
    actorId = row?.actorId ?? actorId;
  }
  if (actorId !== run.ownerId)
    await assertScheduleActor(db, actorId, run.serviceId, run);
  return actorId;
}
