import type { PrismaService } from '@/prisma/prisma.service';

export async function minecraftPortOptions(
  prisma: PrismaService,
  nodeId: string | null,
  serviceId: string,
  currentPort?: number,
) {
  if (!nodeId) return { pooled: false, available: [] as number[] };
  const pools = await prisma.nodePortPool.findMany({
    where: { nodeId, protocol: 'tcp' },
    orderBy: { startPort: 'asc' },
  });
  if (!pools.length) return { pooled: false, available: [] as number[] };
  const [primary, reservations] = await Promise.all([
    prisma.servicePortAllocation.findMany({
      where: { nodeId, protocol: 'tcp', serviceId: { not: serviceId } },
      select: { hostPort: true },
    }),
    prisma.nodePortReservation.findMany({
      where: { nodeId, protocol: 'tcp', serviceId: { not: serviceId } },
      select: { hostPort: true },
    }),
  ]);
  const occupied = new Set(
    [...primary, ...reservations].map((row) => row.hostPort),
  );
  const available: number[] = [];
  for (const pool of pools) {
    if (!pool.isEnabled) continue;
    for (
      let port = pool.startPort;
      port <= pool.endPort && available.length < 200;
      port++
    )
      if (!occupied.has(port)) available.push(port);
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
