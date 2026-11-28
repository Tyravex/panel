import type { Prisma } from '@prisma/client';

/** Attach unconfigured legacy wildcard resources without changing port publications. */
export async function adoptLegacyAddress(
  tx: Prisma.TransactionClient,
  nodeId: string,
  addressId: string,
) {
  const where = { nodeId, addressId: null, bindIp: '0.0.0.0' };
  const data = { addressId };
  await tx.nodePortPool.updateMany({ where, data });
  await tx.servicePortAllocation.updateMany({ where, data });
  await tx.nodePortReservation.updateMany({ where, data });
}
