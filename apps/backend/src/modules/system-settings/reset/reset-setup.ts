import type { Prisma, PrismaClient } from '@prisma/client';
import { resumeResetPluginCleanup } from './reset-plugin-files';
import { isFreshInstallation } from '@/modules/setup/setup-state';
import { rotateSetupToken } from '@/modules/setup/setup-token-file';
import { storedResetPlan } from './panel-reset.service';

/** A committed full-reset receipt authorizes a fresh setup, not the absence of an Owner. */
export async function prepareResetSetup(db: PrismaClient) {
  await resumeResetPluginCleanup(db);
  const rows = await db.systemTask.findMany({
    where: {
      kind: 'PANEL_RESET',
      status: { in: ['RESET_DB_DONE', 'RESET_DONE'] },
    },
    orderBy: { createdAt: 'desc' },
    take: 1,
  });
  const row = rows[0];
  if (!row || storedResetPlan(row.payload).selection.mode !== 'full')
    return false;
  if (!(await isFreshInstallation(db))) return false;
  const result = row.result as Prisma.InputJsonObject | null;
  if (row.status === 'RESET_DB_DONE') {
    // The old Docker environment material must not reinstate the previous code.
    rotateSetupToken({
      file: process.env.TYRAVEX_SETUP_TOKEN_FILE,
      directory: process.env.TYRAVEX_DATA_DIRECTORY,
    });
    await db.systemTask.update({
      where: { id: row.id },
      data: {
        status: 'RESET_DONE',
        finishedAt: new Date(),
        result: { ...result, phase: 'SETUP_READY' },
      },
    });
  } else if (result?.phase !== 'SETUP_READY') return false;
  return true;
}
