import type { Prisma } from '@prisma/client';
/** Record user intent under the existing service/job lock, before any agent dispatch. */
export async function setServiceDesiredState(
  tx: Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>,
  serviceId: string,
  state: 'RUNNING' | 'STOPPED',
) {
  const rows = await tx.$queryRaw<
    { ready: boolean }[]
  >`SELECT to_regclass('public."ServiceRuntimePolicy"') IS NOT NULL AS ready`;
  if (!rows?.[0]?.ready) return;
  await tx.$executeRaw`UPDATE "ServiceRuntimePolicy" SET "desiredState"=${state},"version"="version"+1,"updatedAt"=CURRENT_TIMESTAMP WHERE "serviceId"=${serviceId}`;
}
