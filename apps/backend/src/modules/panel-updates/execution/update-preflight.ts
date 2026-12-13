import { BadRequestException } from '@nestjs/common';
import {
  resolvePluginCompatibility,
  PLUGIN_API_VERSION,
  type PluginCompatibility,
} from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import { nativePluginDefinition } from '@/modules/plugins/functional/native-plugin-registry';
import { readPluginJson } from '@/modules/plugins/storage/plugin-json-reader';

export async function updateSnapshot(prisma: PrismaService, version: string) {
  const rows = await prisma.$queryRaw<
    {
      migration_name: string;
      checksum: string;
      finished_at: Date | null;
      rolled_back_at: Date | null;
    }[]
  >`SELECT migration_name, checksum, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at`;
  if (rows.some((row) => !row.finished_at && !row.rolled_back_at))
    throw new BadRequestException('UPDATE_MIGRATION_HISTORY_CHANGED');
  const plugins = await prisma.plugin.findMany({
    where: { status: { in: ['INSTALLED', 'DISABLED'] } },
    select: { id: true, version: true, storagePath: true, type: true },
  });
  const nativePluginIds: string[] = [];
  const nativePluginVersions: Record<string, string> = {};
  let compatibilityReady = true;
  for (const plugin of plugins) {
    const native = nativePluginDefinition(plugin.id);
    if (native) {
      nativePluginIds.push(plugin.id);
      nativePluginVersions[plugin.id] = plugin.version;
    } else if (!['LANGUAGE', 'THEME'].includes(plugin.type)) {
      compatibilityReady = false;
      continue;
    }
    try {
      const manifest = (native?.manifest ??
        (await readPluginJson(`${plugin.storagePath}/manifest.json`))) as {
        compatibility?: PluginCompatibility;
      };
      if (
        !resolvePluginCompatibility(manifest.compatibility, {
          panelVersion: version,
          pluginApiVersion: PLUGIN_API_VERSION,
        }).compatible
      )
        compatibilityReady = false;
    } catch {
      compatibilityReady = false;
    }
  }
  return {
    migrations: rows
      .filter((row) => row.finished_at && !row.rolled_back_at)
      .map((row) => ({ name: row.migration_name, sha256: row.checksum })),
    nativePluginIds,
    nativePluginVersions,
    pluginApiVersion: PLUGIN_API_VERSION,
    compatibilityReady,
  };
}
export async function assertUpdateIdle(prisma: PrismaService) {
  const [jobs, commands, schedules, plugins, tasks] = await Promise.all([
    prisma.job.count({
      where: { status: { in: ['RUNNING', 'DISPATCHING', 'QUEUED'] } },
    }),
    prisma.agentCommand.count({
      where: { status: { in: ['PREPARED', 'SENT', 'ACCEPTED', 'UNKNOWN'] } },
    }),
    prisma.serviceScheduleRun.count({ where: { status: 'RUNNING' } }),
    prisma.plugin.count({
      where: { status: { in: ['INSTALLING', 'UNINSTALLING'] } },
    }),
    prisma.systemTask.count({
      where: {
        kind: { not: 'PANEL_UPDATE' },
        status: { in: ['RUNNING', 'RESET_RUNNING', 'RESET_DB_DONE'] },
      },
    }),
  ]);
  if (jobs + commands + schedules + plugins + tasks)
    throw new BadRequestException('UPDATE_ACTIVE_OPERATIONS');
}
