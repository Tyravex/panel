import type { Prisma } from '@prisma/client';
import {
  VALHEIM_NETWORK,
  SEVEN_DAYS_NETWORK,
  type ServiceSteamProject,
  type EggManifest,
} from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';

export async function steamInstallProject(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
  manifest?: EggManifest,
): Promise<ServiceSteamProject> {
  const sevenDays = manifest?.id === 'tyravex.sevendaystodie.vanilla';
  const [primary] = await allocatePortGroup(
    tx,
    serviceId,
    nodeId,
    sevenDays ? SEVEN_DAYS_NETWORK : VALHEIM_NETWORK,
  );
  return {
    kind: 'steam',
    appId: sevenDays ? 294420 : 896660,
    hostPort: primary.hostPort,
    ...(primary.hostIp ? { hostIp: primary.hostIp } : {}),
    subdirectory: '.',
  };
}
