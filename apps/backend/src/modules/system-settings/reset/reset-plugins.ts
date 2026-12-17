import { Prisma } from '@prisma/client';
import type { PanelResetPlugin } from '@shared/types';
import {
  NATIVE_PLUGIN_DEFINITIONS,
  lockNativePlugin,
} from '@/modules/plugins/functional/native-plugin-registry';
import { supportsNativePluginVersion } from '@/modules/plugins/functional/native-plugin-version';
import { getPluginStorageRoot } from '@/modules/plugins/storage/plugin-storage.config';
import { pluginPackageDirectory } from '@/modules/plugins/storage/plugin-package-directory';

export async function resetPluginInventory(
  db: Prisma.TransactionClient,
  retain: boolean,
) {
  const plugins = await db.plugin.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      type: true,
      version: true,
      status: true,
      storagePath: true,
      uninstallOperationId: true,
      updatedAt: true,
    },
  });
  const schemas = await db.$queryRaw<{ name: string }[]>`
    SELECT nspname AS name FROM pg_namespace
    WHERE nspname NOT IN ('public','information_schema','tyravex_legacy_hosting')
      AND nspname NOT LIKE 'pg_%' ORDER BY nspname`;
  const blockers = new Set<string>();
  const definitions = NATIVE_PLUGIN_DEFINITIONS;
  const root = getPluginStorageRoot();
  const packages: { id: string; storagePath: string }[] = [];
  const entries: PanelResetPlugin[] = [];
  const unknownSchemas: string[] = [];
  for (const plugin of plugins) {
    const native = definitions.find(
      (definition) => definition.manifest.id === plugin.id,
    );
    if (
      !retain &&
      (!['INSTALLED', 'DISABLED'].includes(plugin.status) ||
        plugin.uninstallOperationId)
    )
      blockers.add('RESET_ACTIVE_OPERATIONS');
    if (native || plugin.storagePath.startsWith('native/')) {
      if (
        !retain &&
        (!native ||
          plugin.type !== 'INTEGRATION' ||
          plugin.storagePath !== `native/${plugin.id}` ||
          !supportsNativePluginVersion(native.manifest, plugin.version))
      )
        blockers.add('RESET_PLUGIN_UNSUPPORTED');
      if (
        !retain &&
        native &&
        !schemas.some(({ name }) => name === native.manifest.database.schema)
      )
        blockers.add('RESET_PLUGIN_SCHEMA_INVALID');
      if (
        !schemas.some(({ name }) => name === native?.manifest.database.schema)
      )
        entries.push({
          id: plugin.id,
          version: plugin.version,
          schema: native?.manifest.database.schema ?? null,
          retained: retain,
          orphaned: false,
          tables: [],
        });
    } else {
      if (!retain) {
        try {
          pluginPackageDirectory(root, plugin.id, plugin.storagePath);
          if (!['LANGUAGE', 'THEME'].includes(plugin.type)) throw new Error();
          packages.push({ id: plugin.id, storagePath: plugin.storagePath });
        } catch {
          blockers.add('RESET_PLUGIN_STORAGE_INVALID');
        }
      }
      entries.push({
        id: plugin.id,
        version: plugin.version,
        schema: null,
        retained: retain,
        orphaned: false,
        tables: [],
      });
    }
  }
  for (const { name } of schemas) {
    const definition = definitions.find(
      ({ manifest }) => manifest.database.schema === name,
    );
    if (!definition || !/^plugin_[a-z][a-z0-9_]*$/.test(name)) {
      unknownSchemas.push(name);
      if (!retain) blockers.add('RESET_UNKNOWN_SCHEMA');
      continue;
    }
    const plugin = plugins.find(({ id }) => id === definition.manifest.id);
    const tables = await db.$queryRaw<{ name: string }[]>`
      SELECT tablename AS name FROM pg_tables WHERE schemaname=${name} ORDER BY tablename`;
    const counts: { name: string; count: number }[] = [];
    for (const table of tables) {
      // The schema belongs to a compiled definition; catalog identifiers are quoted, never executed as SQL.
      const identifier = [name, table.name]
        .map((part) => `"${part.replace(/"/g, '""')}"`)
        .join('.');
      const count = await db.$queryRaw<{ count: bigint }[]>(
        Prisma.sql`SELECT count(*) AS count FROM ${Prisma.raw(identifier)}`,
      );
      counts.push({ name: table.name, count: Number(count[0].count) });
    }
    entries.push({
      id: definition.manifest.id,
      version: plugin?.version ?? null,
      schema: name,
      retained: retain,
      orphaned: !plugin,
      tables: counts,
    });
  }
  // Keep the entire inventory in the reviewed fingerprint, including inactive or orphaned data.
  return {
    entries,
    unknownSchemas,
    blockers: [...blockers],
    fingerprint: {
      plugins,
      schemas,
      entries: retain
        ? entries.map((entry) => ({ ...entry, tables: undefined }))
        : entries,
      ...(packages.length ? { root } : {}),
    },
    packages,
  };
}

/** Runs only after workers stop and inside the same transaction as core data deletion. */
export async function removeResetPluginData(
  db: Prisma.TransactionClient,
  inventory: Awaited<ReturnType<typeof resetPluginInventory>>,
) {
  for (const entry of inventory.entries.filter(
    (plugin) => !plugin.retained && plugin.schema,
  )) {
    const definition = NATIVE_PLUGIN_DEFINITIONS.find(
      ({ manifest }) => manifest.id === entry.id,
    );
    if (!definition) throw new Error('RESET_PLUGIN_UNSUPPORTED');
    await lockNativePlugin(db, entry.id);
    await db.plugin.updateMany({
      where: { id: entry.id, status: 'INSTALLED' },
      data: { status: 'DISABLED' },
    });
    await definition.onDisable?.(db);
    await definition.beforeUninstall?.(db);
    // Plugin-owned RESTRICT cleanup rejects unexpected dependencies and rolls back the complete reset.
    await definition.removeData(db);
  }
}
