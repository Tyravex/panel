import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ServiceSteamProject } from '@shared/types';

export async function steamInstallProject(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
): Promise<ServiceSteamProject> {
  await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`;
  const existing = await tx.servicePortAllocation.findUnique({
    where: { serviceId },
  });
  if (existing) {
    const query = await tx.nodePortReservation.findFirst({
      where: {
        serviceId,
        nodeId,
        protocol: 'udp',
        hostPort: existing.hostPort + 1,
        label: 'valheim-query',
      },
    });
    if (existing.nodeId !== nodeId || existing.protocol !== 'udp' || !query)
      throw new ConflictException('STEAM_PORT_ALLOCATION_INVALID');
    return {
      kind: 'steam',
      appId: 896660,
      hostPort: existing.hostPort,
      subdirectory: '.',
    };
  }
  const [pools, allocations, reservations] = await Promise.all([
    tx.nodePortPool.findMany({
      where: { nodeId, protocol: 'udp' },
      orderBy: { startPort: 'asc' },
    }),
    tx.servicePortAllocation.findMany({ where: { nodeId, protocol: 'udp' } }),
    tx.nodePortReservation.findMany({ where: { nodeId, protocol: 'udp' } }),
  ]);
  const taken = new Set(
    [...allocations, ...reservations].map((item) => item.hostPort),
  );
  const ranges = pools.length
    ? pools
        .filter((pool) => pool.isEnabled)
        .map((pool) => [pool.startPort, pool.endPort])
    : [[2456, 65535]];
  let hostPort: number | undefined;
  for (const [start, end] of ranges) {
    for (
      let port = Math.max(start, 1024);
      port < Math.min(end, 65535);
      port++
    ) {
      if (!taken.has(port) && !taken.has(port + 1)) {
        hostPort = port;
        break;
      }
    }
    if (hostPort !== undefined) break;
  }
  if (hostPort === undefined)
    throw new ConflictException('STEAM_PORT_PAIR_UNAVAILABLE');
  await tx.servicePortAllocation.create({
    data: { serviceId, nodeId, hostPort, protocol: 'udp' },
  });
  await tx.nodePortReservation.create({
    data: {
      serviceId,
      nodeId,
      hostPort: hostPort + 1,
      protocol: 'udp',
      label: 'valheim-query',
    },
  });
  return { kind: 'steam', appId: 896660, hostPort, subdirectory: '.' };
}
