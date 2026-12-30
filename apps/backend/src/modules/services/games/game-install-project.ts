import { advertisedImpostorAddress } from './impostor-public-address';
import type { Prisma } from '@prisma/client';
import {
  HYTALE_NETWORK,
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  type ServiceNativeArchiveProject,
  type EggManifest,
  type ServiceHytaleProject,
} from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { steamInstallProject } from '../steam/steam-install-project';

/** Ports are resolved under the same service/node locks as the durable job snapshot. */
export async function gameInstallProject(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
  manifest: EggManifest,
) {
  if (manifest.catalog?.install.mode === 'native-archive') {
    const recipe = nativeArchiveRecipe(manifest.id);
    if (!recipe) throw new Error('GAME_RECIPE_UNSUPPORTED');
    const [primary] = await allocatePortGroup(
      tx,
      serviceId,
      nodeId,
      nativeArchiveNetwork(recipe),
    );
    return {
      kind: 'native-game',
      recipeId: recipe.id,
      hostPort: primary.hostPort,
      ...(primary.hostIp ? { hostIp: primary.hostIp } : {}),
      ...(recipe.id === 'impostor'
        ? {
            advertisedIp: await advertisedImpostorAddress(
              tx,
              serviceId,
              nodeId,
            ),
          }
        : {}),
      subdirectory: '.',
    } satisfies ServiceNativeArchiveProject;
  }
  if (manifest.catalog?.install.mode !== 'hytale')
    return steamInstallProject(tx, serviceId, nodeId, manifest);
  const [primary] = await allocatePortGroup(
    tx,
    serviceId,
    nodeId,
    HYTALE_NETWORK,
  );
  return {
    kind: 'hytale',
    hostPort: primary.hostPort,
    ...(primary.hostIp ? { hostIp: primary.hostIp } : {}),
    subdirectory: '.',
  } satisfies ServiceHytaleProject;
}
