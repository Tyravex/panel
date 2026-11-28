import type { PrismaService } from '@/prisma/prisma.service';
import {
  selectNodeAddress,
  bindingConflictWhere,
  WILDCARD_BIND,
} from './addresses/address-policy';

export async function minecraftPortOptions(
  prisma: PrismaService,
  nodeId: string | null,
  serviceId: string,
  currentPort?: number,
  addressId?: string,
) {
  if (!nodeId) return { pooled: false, available: [] as number[] };
  const address = await selectNodeAddress(prisma, nodeId, undefined, addressId);
  const bindIp = address?.bindIp ?? WILDCARD_BIND;
  const pools = await prisma.nodePortPool.findMany({
    where: { nodeId, protocol: 'tcp', addressId: address?.id ?? null, bindIp },
    orderBy: { startPort: 'asc' },
    include: { exclusions: { select: { hostPort: true } } },
  });
  if (!pools.length) return { pooled: false, available: [] as number[] };
  const [primary, reservations] = await Promise.all([
    prisma.servicePortAllocation.findMany({
      where: {
        nodeId,
        protocol: 'tcp',
        serviceId: { not: serviceId },
        ...bindingConflictWhere(bindIp),
      },
      select: { hostPort: true },
    }),
    prisma.nodePortReservation.findMany({
      where: {
        nodeId,
        protocol: 'tcp',
        serviceId: { not: serviceId },
        ...bindingConflictWhere(bindIp),
      },
      select: { hostPort: true },
    }),
  ]);
  const occupied = new Set(
    [...primary, ...reservations].map((row) => row.hostPort),
  );
  const available: number[] = [];
  for (const pool of pools) {
    if (!pool.isEnabled) continue;
    const excluded = new Set(pool.exclusions?.map((row) => row.hostPort));
    for (
      let port = pool.startPort;
      port <= pool.endPort && available.length < 200;
      port++
    )
      if (!occupied.has(port) && !excluded.has(port)) available.push(port);
    if (available.length >= 200) break;
  }
  if (
    currentPort &&
    !occupied.has(currentPort) &&
    !available.includes(currentPort)
  )
    available.unshift(currentPort);
  return { pooled: true, available };
}
