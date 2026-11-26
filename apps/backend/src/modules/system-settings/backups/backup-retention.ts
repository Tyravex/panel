import { Prisma } from '@prisma/client';
import type { BackupSettings } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { PanelBackupStore } from './panel-backup.store';

export type BackupSource = 'manual' | 'automatic';
export function backupSource(task: {
  payload?: unknown;
  dedupeKey?: string | null;
}): BackupSource {
  const payload = task.payload as { source?: unknown } | null;
  return payload?.source === 'automatic' ||
    task.dedupeKey?.startsWith('panel-backup:')
    ? 'automatic'
    : 'manual';
}
export async function applyBackupRetention(
  prisma: PrismaService,
  store: PanelBackupStore,
  config: BackupSettings,
  source: BackupSource,
) {
  const limit =
    source === 'manual' ? config.manualRetentionCount : config.retentionCount;
  let kept = 0,
    cursor: string | undefined;
  // Page through history so removed archives cannot hide older live copies.
  for (;;) {
    const rows = await prisma.systemTask.findMany({
      where: { kind: 'PANEL_BACKUP', status: 'SUCCEEDED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const row of rows) {
      const result = row.result as Prisma.InputJsonObject | null;
      if (result?.deleted || backupSource(row) !== source) continue;
      if (++kept <= limit) continue;
      await store.remove(row.id).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
      });
      await prisma.systemTask.update({
        where: { id: row.id },
        data: { result: { ...result, deleted: true } },
      });
    }
    if (rows.length < 100) break;
    cursor = rows[rows.length - 1].id;
  }
}
