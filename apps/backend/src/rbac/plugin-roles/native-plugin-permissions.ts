import type { Prisma } from '@prisma/client';
import { RBAC_V2_PERMISSIONS } from '@shared/types';
import { backendPlugins } from '@/plugins/generated';
import { acceptedNativePluginVersions } from '@/modules/plugins/functional/native-plugin-version';
import { pluginHostCompatibility } from '@/modules/plugins/sdk/plugin-host-compatibility';

/** Only capabilities belonging to active, reviewed plugin entries remain effective. */
const dynamicPlugins = backendPlugins
  .map((entry) => entry.definition.manifest)
  .filter(
    (manifest) => pluginHostCompatibility(manifest.compatibility).compatible,
  );

export async function filterEnabledNativePermissions(
  db: Pick<Prisma.TransactionClient, 'plugin'>,
  permissions: readonly string[],
): Promise<string[]> {
  const known = permissions.filter(
    (permission) =>
      (RBAC_V2_PERMISSIONS as readonly string[]).includes(permission) ||
      dynamicPlugins.some((plugin) => plugin.permissions.includes(permission)),
  );
  const relevant = dynamicPlugins.filter((plugin) =>
    plugin.permissions.some((permission) => known.includes(permission)),
  );
  if (!relevant.length) return known;
  let active: { id: string }[] = [];
  try {
    active = await db.plugin.findMany({
      where: {
        type: 'INTEGRATION',
        status: 'INSTALLED',
        OR: relevant.map((plugin) => ({
          id: plugin.id,
          storagePath: `native/${plugin.id}`,
          version: { in: acceptedNativePluginVersions(plugin) },
        })),
      },
      select: { id: true },
    });
    if (!Array.isArray(active)) active = [];
  } catch {
    // Optional plugin storage must not block authentication or retain its capability on failure.
  }
  const suspended = new Set(
    relevant
      .filter((plugin) => !active.some((row) => row.id === plugin.id))
      .flatMap((plugin) => [...plugin.permissions]),
  );
  return known.filter(
    (permission) =>
      (RBAC_V2_PERMISSIONS as readonly string[]).includes(permission) ||
      !suspended.has(permission),
  );
}
