import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

/** Use the same Node row lock as the update claim, closing the check/dispatch race. */
export async function assertNodeNotUpdating(
  tx: Prisma.TransactionClient,
  nodeId: string,
) {
  await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id"=${nodeId} FOR UPDATE`;
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "NodeAgentUpdateOperation" WHERE "nodeId"=${nodeId} AND "status" IN ('RUNNING','UNKNOWN') LIMIT 1`;
  if (rows.length) throw new ConflictException('NODE_AGENT_UPDATING');
}
