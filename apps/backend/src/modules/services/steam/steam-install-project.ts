import type { Prisma } from '@prisma/client';
import { VALHEIM_NETWORK, type ServiceSteamProject } from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';

export async function steamInstallProject(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
): Promise<ServiceSteamProject> {
  const [primary] = await allocatePortGroup(
    tx,
    serviceId,
    nodeId,
    VALHEIM_NETWORK,
  );
  return {
    kind: 'steam',
    appId: 896660,
    hostPort: primary.hostPort,
    ...(primary.hostIp ? { hostIp: primary.hostIp } : {}),
    subdirectory: '.',
  };
}
