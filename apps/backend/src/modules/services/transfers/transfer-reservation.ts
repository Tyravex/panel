import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export const ACTIVE_TRANSFERS = ['QUEUED', 'RUNNING', 'UNKNOWN'] as const;
/** The caller already holds the Service row lock. Missing additive schema keeps old deployments usable. */
export async function assertTransferIdle(
  tx: Prisma.TransactionClient,
  serviceId: string,
) {
  if (!tx.serviceTransfer) return;
  const ready = await tx.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceTransfer"') IS NOT NULL AS ready`;
  if (!ready?.[0]?.ready) return;
  if (
    await tx.serviceTransfer.count({
      where: { serviceId, status: { in: [...ACTIVE_TRANSFERS] } },
    })
  )
    throw new ConflictException('SERVICE_TRANSFER_ACTIVE');
}
