import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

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
