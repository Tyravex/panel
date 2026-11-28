import { Prisma } from '@prisma/client';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';

/** Compare durable activity without holding Service while the workspace broker takes its own lock. */
export async function networkActivity(
  tx: Prisma.TransactionClient,
  serviceId: string,
): Promise<string> {
  const rows = await tx.$queryRaw<{ jobs: string; mutations: string }[]>`
    SELECT
      (SELECT md5(COALESCE(string_agg(jsonb_build_array("id", "status", "startedAt", "finishedAt")::text, ',' ORDER BY "id"), '')) FROM "Job" WHERE "serviceId" = ${serviceId}) AS jobs,
      (SELECT md5(COALESCE(string_agg(jsonb_build_array("id", "status", "finishedAt")::text, ',' ORDER BY "id"), '')) FROM "ServiceWorkspaceOperation" WHERE "serviceId" = ${serviceId} AND NOT ("operation" = ANY(ARRAY[${Prisma.join([...WORKSPACE_READS])}]::text[]))) AS mutations`;
  if (!rows[0]) throw new Error('NETWORK_ACTIVITY_UNAVAILABLE');
  return `${rows[0].jobs}:${rows[0].mutations}`;
}
