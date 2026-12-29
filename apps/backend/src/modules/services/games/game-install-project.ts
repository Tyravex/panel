import type { Prisma } from '@prisma/client';
import {
  HYTALE_NETWORK,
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
