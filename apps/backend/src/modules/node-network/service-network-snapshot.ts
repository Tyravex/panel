import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { resolveEggNetwork, type EggManifest } from '@shared/types';
import { networkBindings, networkBlockers } from './service-network.policy';
import { serviceAddressHost } from './addresses/service-address';

/** Revalidate at job creation, including direct API calls which bypass readiness UI. */
export async function serviceNetworkSnapshot(
  tx: Prisma.TransactionClient,
  service: { id: string; nodeId: string | null },
  manifest: EggManifest,
) {
  const requirements = resolveEggNetwork(manifest);
  const [node, primary, reservations] = await Promise.all([
    service.nodeId
      ? tx.node.findUnique({
          where: { id: service.nodeId },
          select: {
            connectionHost: true,
            domainEndpoint: { select: { hostname: true } },
          },
        })
      : null,
    tx.servicePortAllocation.findUnique({
      where: { serviceId: service.id },
      include: { address: true },
    }),
    tx.nodePortReservation.findMany({ where: { serviceId: service.id } }),
  ]);
  const blockers = networkBlockers(
    requirements,
    serviceAddressHost({ ...service, node, portAllocation: primary }),
    primary,
    reservations,
    service.nodeId,
  );
  if (blockers.length) throw new BadRequestException(blockers[0]);
  // Bind from administrator-managed reservations, never from client-supplied port values.
  return networkBindings(requirements, primary, reservations, service.nodeId);
}
