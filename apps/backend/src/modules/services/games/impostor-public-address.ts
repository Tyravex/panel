import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isIP } from 'node:net';

/** Matchmaking must advertise the administrator's allocation, never a user-supplied bind or port. */
export async function advertisedImpostorAddress(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
): Promise<string> {
  const allocation = await tx.servicePortAllocation.findUnique({
    where: { serviceId },
    select: {
      addressId: true,
      address: { select: { host: true, ipv4: true } },
    },
  });
  let candidates: Array<string | null | undefined>;
  if (allocation?.addressId) {
    // Never fall back to another address when a particular interface was allocated.
    candidates = [allocation.address?.ipv4, allocation.address?.host];
  } else {
    const [endpoint, node] = await Promise.all([
      tx.nodeDomainEndpoint.findUnique({
        where: { nodeId },
        select: { ipv4: true },
      }),
      tx.node.findUnique({
        where: { id: nodeId },
        select: { connectionHost: true },
      }),
    ]);
    candidates = [endpoint?.ipv4, node?.connectionHost];
  }
  return selectAdvertisedImpostorIPv4(candidates);
}

/** Readiness and durable provisioning use the same address rules without DNS lookups. */
export function selectAdvertisedImpostorIPv4(
  candidates: Array<string | null | undefined>,
): string {
  const address = candidates.find((candidate) => {
    if (!candidate || isIP(candidate) !== 4) return false;
    const first = Number(candidate.split('.')[0]);
    return first > 0 && first < 224 && candidate !== '255.255.255.255';
  });
  if (!address) throw new ConflictException('NETWORK_ADVERTISED_IPV4_REQUIRED');
  return address;
}
