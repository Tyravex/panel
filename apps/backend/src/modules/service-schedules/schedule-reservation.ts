import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function assertScheduleReservation(
  tx: Prisma.TransactionClient,
  serviceId: string,
  runId?: string,
  ownerId?: number,
  nodeId?: string | null,
) {
  if (
    runId &&
    !(await tx.serviceScheduleRun.findFirst({
      where: {
        id: runId,
        serviceId,
        ownerId,
        nodeId,
        status: 'RUNNING',
        expiresAt: { gt: new Date() },
      },
    }))
  )
    throw new ConflictException('SCHEDULE_RESERVATION_EXPIRED');
  if (
    await tx.serviceScheduleRun?.count({
      where: {
        serviceId,
        status: 'RUNNING',
        ...(runId ? { id: { not: runId } } : {}),
      },
    })
  )
    throw new ConflictException('SCHEDULE_OPERATION_ACTIVE');
}
