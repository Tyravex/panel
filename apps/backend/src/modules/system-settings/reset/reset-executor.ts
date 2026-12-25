import { Prisma, PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { PanelBackupStore } from '../backups/panel-backup.store';
import { assertResetOwner, storedResetPlan } from './panel-reset.service';
import { deletionOrder, resetTableSql } from './reset-catalog';
import { resetInventory, type ResetDb } from './reset-inventory';
import { removeResetPluginData } from './reset-plugins';
import { finalizeResetPluginFiles } from './reset-plugin-files';
import { getPluginStorageRoot } from '@/modules/plugins/storage/plugin-storage.config';
import { removeResetDerivedPreferences } from './reset-derived-preferences';

export function resetDatabase() {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    }),
  });
}
async function assertExclusiveProcess(db: ResetDb) {
  const others = await db.$queryRaw<
    { count: bigint }[]
  >`SELECT count(*) AS count FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()`;
  if (Number(others[0].count)) throw new Error('RESET_OTHER_DATABASE_CLIENTS');
}
/** Called only after Nest, agent transports and workers have finished shutdown. */
export async function executeOfflineReset(
  db: PrismaClient,
  id: string,
  backups: PanelBackupStore,
) {
  const row = await db.systemTask.findUniqueOrThrow({ where: { id } });
  if (
    row.kind !== 'PANEL_RESET' ||
    row.status !== 'RESET_RUNNING' ||
    !row.actorId
  )
    throw new Error('RESET_PLAN_UNAVAILABLE');
  const plan = storedResetPlan(row.payload);
  let backupId: string | undefined;
  try {
    await assertExclusiveProcess(db);
    await assertResetOwner(db, row.actorId);
    const before = await resetInventory(db, plan.selection);
    if (before.blockers.length) throw new Error(before.blockers[0]);
    if (before.fingerprint !== plan.fingerprint)
      throw new Error('RESET_PLAN_CHANGED');
    await db.systemTask.update({
      where: { id },
      data: { result: { phase: 'BACKUP' } },
    });
    backupId = randomUUID();
    const backup = await backups.create(backupId, true);
    await backups.verify(backupId, backup.sha256);
    await db.systemTask.update({
      where: { id },
      data: {
        result: { phase: 'RESETTING', backupId, backupSha256: backup.sha256 },
      },
    });
    await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847210, 1)::text`;
        if (
          !(await tx.systemTask.count({
            where: { id, kind: 'PANEL_RESET', status: 'RESET_RUNNING' },
          }))
        )
          throw new Error('RESET_PLAN_UNAVAILABLE');
        await assertExclusiveProcess(tx);
        const current = await resetInventory(tx, plan.selection);
        if (current.blockers.length) throw new Error(current.blockers[0]);
        if (current.fingerprint !== plan.fingerprint)
          throw new Error('RESET_PLAN_CHANGED');
        // Lock every reviewed table. No CASCADE or dynamically supplied identifiers.
        const tables = current.tables.map((table) => table.name);
        await tx.$executeRaw(
          Prisma.sql`LOCK TABLE ${Prisma.raw([...tables.map(resetTableSql), 'public."SystemTask"'].join(','))} IN ACCESS EXCLUSIVE MODE NOWAIT`,
        );
        await assertExclusiveProcess(tx);
        await removeResetPluginData(tx, current.plugins);
        await removeResetDerivedPreferences(
          tx,
          current.retained,
          current.keepOtherAccounts,
          row.actorId!,
        );
        for (const name of deletionOrder(
          current.tables
            .filter((table) => !table.retained)
            .map((table) => table.name),
          current.edges,
        ))
          await tx.$executeRaw(
            Prisma.sql`DELETE FROM ${Prisma.raw(resetTableSql(name))}`,
          );
        if (plan.selection.mode === 'selective') {
          if (!current.keepOtherAccounts) {
            await tx.userMfa.deleteMany({
              where: { userId: { not: row.actorId! } },
            });
            await tx.userRole.deleteMany({
              where: { userId: { not: row.actorId! } },
            });
            await tx.user.deleteMany({ where: { id: { not: row.actorId! } } });
          }
          // Installation identity and RBAC remain valid; every session must authenticate again.
          await tx.panelSetting.create({
            data: {
              key: 'rbac:default_roles_initialized:v2',
              booleanValue: true,
            },
          });
          await tx.panelSetting.create({
            data: { key: 'registrationEnabled', booleanValue: false },
          });
          await tx.panelInstallation.updateMany({
            data: { defaultLanguage: 'en', timeZone: 'UTC', onboarding: {} },
          });
          await tx.adminAuditLog.create({
            data: {
              actorId: row.actorId,
              action: 'SYSTEM_CONFIGURATION_UPDATED',
              targetType: 'PANEL_SETTING',
              targetId: id,
              metadata: {
                operation: 'PANEL_RESET',
                mode: plan.selection.mode,
                keep: current.effectiveKeep,
                backupId,
              },
            },
          });
        }
        // Backup files and their descriptors are never subject to destructive reset retention.
        await tx.systemTask.deleteMany({
          where: {
            kind: { notIn: ['PANEL_RESET', 'PANEL_BACKUP', 'BACKUP_VERIFY'] },
          },
        });
        await tx.systemTask.update({
          where: { id },
          data: {
            status:
              current.plugins.packages.length || plan.selection.mode === 'full'
                ? 'RESET_DB_DONE'
                : 'RESET_DONE',
            finishedAt: new Date(),
            result: {
              phase: current.plugins.packages.length
                ? 'PLUGIN_CLEANUP'
                : plan.selection.mode === 'full'
                  ? 'SETUP'
                  : 'DONE',
              backupId,
              backupSha256: backup.sha256,
              ...(current.plugins.packages.length
                ? {
                    pluginFiles: {
                      root: getPluginStorageRoot(),
                      packages: current.plugins.packages,
                    },
                  }
                : {}),
            },
          },
        });
      },
      { timeout: 60000 },
    );
    await finalizeResetPluginFiles(db, id);
  } catch (error) {
    // Files are removed only after database commit. Preserve that durable outcome
    // and resume cleanup at startup instead of reporting a database rollback.
    await db.systemTask.updateMany({
      where: {
        id,
        status: 'RESET_DB_DONE',
        result: { path: ['phase'], equals: 'PLUGIN_CLEANUP' },
      },
      data: { errorCode: 'RESET_PLUGIN_CLEANUP_PENDING' },
    });
    const allowed = [
      'RESET_OTHER_DATABASE_CLIENTS',
      'RESET_PLAN_CHANGED',
      'RESET_ACTIVE_OPERATIONS',
      'RESET_REMOTE_RESOURCES',
      'RESET_UNINSTALL_PLUGINS',
      'RESET_PLUGIN_DATA_REMAIN',
      'RESET_UNKNOWN_SCHEMA',
      'RESET_CYCLIC_SCHEMA',
      'RESET_OWNER_REQUIRED',
      'RESET_PLUGIN_UNSUPPORTED',
      'RESET_PLUGIN_SCHEMA_INVALID',
      'RESET_PLUGIN_STORAGE_INVALID',
    ];
    const errorCode =
      error instanceof Error && allowed.includes(error.message)
        ? error.message
        : 'RESET_FAILED_SAFELY';
    // A lost commit acknowledgement is not proof of rollback. Preserve committed receipts.
    await db.systemTask.updateMany({
      where: { id, status: 'RESET_RUNNING' },
      data: {
        status: 'RESET_FAILED',
        errorCode,
        finishedAt: new Date(),
        result: { phase: 'FAILED', ...(backupId ? { backupId } : {}) },
      },
    });
  }
}

export async function runOfflineReset(id: string) {
  const db = resetDatabase();
  const normal = new PanelBackupStore();
  // Emergency copies live outside normal automatic/manual backup retention.
  const emergency = new PanelBackupStore({
    root: join(normal.root, 'reset-safety'),
  });
  try {
    await executeOfflineReset(db, id, emergency);
  } finally {
    await db.$disconnect();
  }
}
