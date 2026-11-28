import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

// Reconciliation claims also take the Service lock, so no DNS update can race a port change.
export async function assertDomainPortChange(
  tx: Prisma.TransactionClient,
  serviceId: string,
  removing: boolean,
) {
  if (
    await tx.serviceDomain.count({
      where: {
        serviceId,
        status: { not: 'RELEASED' },
        OR: [
          { leaseUntil: { gt: new Date() } },
          { status: { in: ['VERIFYING', 'REMOVING'] } },
        ],
      },
    })
  )
    throw new ConflictException('DOMAIN_BUSY');
  if (
    removing &&
    (await tx.serviceDomain.count({
      where: { serviceId, status: { not: 'RELEASED' } },
    }))
  )
    throw new ConflictException('NETWORK_DOMAINS_IN_USE');
}

// Call while holding the Service row lock, before releasing or changing its port.
export async function assertDomainAllocationChange(
  tx: Prisma.TransactionClient,
  serviceId: string,
) {
  if (
    await tx.serviceDomain.count({
      where: { serviceId, kind: 'MANAGED', status: { not: 'RELEASED' } },
    })
  ) {
    throw new ConflictException(
      'Remove hosting subdomains and wait for DNS cleanup before changing the node, Egg or port',
    );
  }
}
