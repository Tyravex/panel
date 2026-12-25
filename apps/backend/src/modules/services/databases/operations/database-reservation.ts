import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function assertDatabaseWorkspaceIdle(
  tx: Prisma.TransactionClient,
  serviceId: string,
) {
  const schema = await tx.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceDatabaseOperation"') IS NOT NULL AS ready`;
  if (!schema?.[0]?.ready) return;
  const [row] = await tx.$queryRaw<
    Array<{ count: number }>
  >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "serviceId"=${serviceId} AND "status" IN ('QUEUED','RUNNING','UNKNOWN')`;
  if (row.count) throw new ConflictException('DATABASE_OPERATION_ACTIVE');
}
