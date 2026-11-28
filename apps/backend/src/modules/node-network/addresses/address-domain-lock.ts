import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** Caller holds Node. Skip busy Service rows to avoid reversing the Service → Node lock order. */
export async function lockAddressDomains(
  tx: Prisma.TransactionClient,
  serviceIds: string[],
) {
  if (!serviceIds.length) return;
  const ids = [...new Set(serviceIds)];
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "Service" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE SKIP LOCKED`;
  if (
    locked.length !== ids.length ||
    (await tx.serviceDomain.count({
      where: { serviceId: { in: ids }, leaseUntil: { gt: new Date() } },
    }))
  )
    throw new ConflictException('NETWORK_CONFIGURATION_LOCKED');
}
