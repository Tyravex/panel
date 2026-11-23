import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

// All port claim paths lock Service first and Node second.
export async function assertPrimaryPortAvailable(
  tx: Prisma.TransactionClient,
  nodeId: string,
  serviceId: string,
  hostPort: number,
) {
  await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`;
  const same = await tx.servicePortAllocation.findUnique({
    where: { serviceId },
  });
  const retained = same?.nodeId === nodeId && same.hostPort === hostPort;
  if (
    await tx.nodePortReservation.count({
      where: {
        nodeId,
        hostPort,
        protocol: 'tcp',
        serviceId: { not: serviceId },
      },
    })
  )
    throw new ConflictException('NETWORK_PORT_IN_USE');
  if (
    !retained &&
    (await tx.nodePortPool.count({ where: { nodeId, protocol: 'tcp' } })) &&
    !(await tx.nodePortPool.count({
      where: {
        nodeId,
        protocol: 'tcp',
        isEnabled: true,
        startPort: { lte: hostPort },
        endPort: { gte: hostPort },
      },
    }))
  )
    throw new ConflictException('NETWORK_PORT_OUTSIDE_POOL');
  await tx.nodePortReservation.deleteMany({
    where: { nodeId, serviceId, hostPort, protocol: 'tcp' },
  });
}
