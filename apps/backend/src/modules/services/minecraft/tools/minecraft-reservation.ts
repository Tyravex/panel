import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MINECRAFT_TOOL_READS } from '@shared/types';
export async function assertMinecraftIdle(
  tx: Prisma.TransactionClient,
  serviceId: string,
) {
  if (!tx.serviceWorkspaceOperation) return;
  if (
    await tx.serviceWorkspaceOperation.count({
      where: {
        serviceId,
        operation: {
          startsWith: 'minecraft.',
          notIn: [...MINECRAFT_TOOL_READS],
        },
        status: 'UNKNOWN',
      },
    })
  )
    throw new ConflictException('MC_RECOVERY_REQUIRED');
}
