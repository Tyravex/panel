import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { assertMinecraftIdle } from '../../minecraft/tools/minecraft-reservation';
import { assertTransferIdle } from '../../transfers/transfer-reservation';
import { assertDatabaseWorkspaceIdle } from '../../databases/operations/database-reservation';
/** Legacy service operations remain available before the additive migration is installed. */
export async function assertSoftwareIdle(
  tx: Prisma.TransactionClient,
  serviceId: string,
  options?: { allowDatabaseStop?: boolean },
) {
  await assertTransferIdle(tx, serviceId);
  await assertMinecraftIdle(tx, serviceId);
  if (!options?.allowDatabaseStop)
    await assertDatabaseWorkspaceIdle(tx, serviceId);
  if (!tx.serviceSoftwareOperation) return;
  const ready = await tx.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceSoftwareOperation"') IS NOT NULL AS ready`;
  if (!ready?.[0]?.ready) return;
  // Uncertain or partially failed replacements still own the reservation until recovery resolves them.
  const active = await tx.serviceSoftwareOperation.count({
    where: {
      serviceId,
      OR: [
        { status: { in: ['EXECUTING', 'UNKNOWN'] } },
        { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
      ],
    },
  });
  if (active) throw new ConflictException('SOFTWARE_OPERATION_ACTIVE');
}
