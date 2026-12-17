import { lstat, mkdir, readdir, rename, rm, rmdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { PrismaClient, Prisma } from '@prisma/client';
import { getPluginStorageRoot } from '@/modules/plugins/storage/plugin-storage.config';
import { pluginPackageDirectory } from '@/modules/plugins/storage/plugin-package-directory';

export interface ResetPluginFiles {
  root: string;
  packages: { id: string; storagePath: string }[];
}
async function info(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
async function directory(path: string, create = false) {
  if (create) {
    try {
      await mkdir(path, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
  const stat = await info(path);
  if (!stat?.isDirectory() || stat.isSymbolicLink())
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
}
async function regularTree(path: string): Promise<void> {
  const stat = await info(path);
  if (!stat || stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory()))
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  if (stat.isDirectory())
    for (const name of await readdir(path)) await regularTree(join(path, name));
}
export async function removeResetPackageFiles(
  resetId: string,
  journal: ResetPluginFiles,
) {
  const root = resolve(getPluginStorageRoot());
  if (journal.root !== root || !/^[a-f0-9-]{36}$/.test(resetId))
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  if (!(await info(root))) return;
  await directory(root);
  const quarantine = join(root, '.resetting');
  await directory(quarantine, true);
  const operation = join(quarantine, resetId);
  await directory(operation, true);
  for (const plugin of journal.packages) {
    const source = pluginPackageDirectory(root, plugin.id, plugin.storagePath);
    const target = join(operation, basename(source));
    // Both paths must be direct children of their reviewed roots before any move or recursive deletion.
    if (dirname(source) !== root || dirname(target) !== operation)
      throw new Error('RESET_PLUGIN_STORAGE_INVALID');
    const [original, staged] = await Promise.all([info(source), info(target)]);
    if (original && staged) throw new Error('RESET_PLUGIN_STORAGE_INVALID');
    if (original) {
      await directory(source);
      await directory(join(source, 'package'));
      await regularTree(source);
      await rename(source, target);
    }
    if (await info(target)) {
      await directory(target);
      await regularTree(target);
      await rm(target, { recursive: true, force: false });
    }
  }
  // Only empty directories owned by this reset may be removed; unknown siblings remain intact.
  await rmdir(operation);
  try {
    await rmdir(quarantine);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOTEMPTY') throw error;
  }
}

function parseJournal(value: Prisma.JsonValue): ResetPluginFiles {
  const journal = value as unknown as ResetPluginFiles;
  if (
    !journal ||
    typeof journal.root !== 'string' ||
    !Array.isArray(journal.packages) ||
    journal.packages.some(
      (item) =>
        !item ||
        typeof item.id !== 'string' ||
        typeof item.storagePath !== 'string',
    )
  )
    throw new Error('RESET_PLUGIN_STORAGE_INVALID');
  return journal;
}

/** Only a committed RESET_DB_DONE receipt permits file deletion; a retry never repeats database reset. */
export async function finalizeResetPluginFiles(db: PrismaClient, id: string) {
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847210, 1)::text`;
      const row = await tx.systemTask.findUnique({ where: { id } });
      if (!row || row.kind !== 'PANEL_RESET' || row.status !== 'RESET_DB_DONE')
        return;
      const result = row.result as Prisma.JsonObject | null;
      if (result?.phase !== 'PLUGIN_CLEANUP') return;
      const peers = await tx.$queryRaw<{ count: bigint }[]>`
      SELECT count(*) AS count FROM pg_stat_activity WHERE datname=current_database()
      AND backend_type='client backend' AND pid<>pg_backend_pid()`;
      if (Number(peers[0].count))
        throw new Error('RESET_OTHER_DATABASE_CLIENTS');
      const payload = row.payload as { selection?: { mode?: string } } | null;
      if (
        !payload?.selection ||
        !['full', 'selective'].includes(payload.selection.mode ?? '')
      )
        throw new Error('RESET_PLAN_INVALID');
      const journal = parseJournal(result.pluginFiles ?? null);
      await removeResetPackageFiles(id, journal);
      const full = payload.selection.mode === 'full';
      await tx.systemTask.update({
        where: { id },
        data: {
          status: full ? 'RESET_DB_DONE' : 'RESET_DONE',
          errorCode: null,
          finishedAt: new Date(),
          result: { ...result, phase: full ? 'SETUP' : 'DONE' },
        },
      });
    },
    { timeout: 60000 },
  );
}

export async function resumeResetPluginCleanup(db: PrismaClient) {
  const rows = await db.systemTask.findMany({
    where: {
      kind: 'PANEL_RESET',
      status: 'RESET_DB_DONE',
      result: { path: ['phase'], equals: 'PLUGIN_CLEANUP' },
    },
    select: { id: true },
  });
  for (const row of rows) await finalizeResetPluginFiles(db, row.id);
}
