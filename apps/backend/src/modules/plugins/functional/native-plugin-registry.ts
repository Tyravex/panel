import type { Prisma } from '@prisma/client';
import { backendPlugins } from '@/plugins/generated';
import type { NativePluginDefinition } from './native-plugin-definition';

export const NATIVE_PLUGIN_DEFINITIONS: readonly NativePluginDefinition[] =
  backendPlugins.map((entry) => entry.definition);

export function nativePluginDefinition(id: string) {
  return NATIVE_PLUGIN_DEFINITIONS.find((plugin) => plugin.manifest.id === id);
}

/** Matches feature read/write locks so disable and schema removal cannot race with active use. */
export async function lockNativePlugin(
  tx: Prisma.TransactionClient,
  id: string,
) {
  if (!nativePluginDefinition(id))
    throw new Error('Unregistered native plugin');
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 1)::text`;
  const lifecycle = `${id}.lifecycle`;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lifecycle}))::text`;
}
