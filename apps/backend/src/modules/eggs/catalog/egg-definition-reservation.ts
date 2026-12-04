import type { Prisma } from '@prisma/client';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';

const pendingStatuses = ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'];
const ordinaryFileMutations = [
  'files.write',
  'files.mkdir',
  'files.rename',
  'files.remove',
  'files.copy',
  'files.archive',
  'files.extract',
];

/** This relaxation only applies when the installed runtime recipe will remain unchanged. */
export function eggDefinitionWorkspaceReservation(
  serviceId: string,
  installed: boolean,
  now = new Date(),
): Prisma.ServiceWorkspaceOperationWhereInput {
  const where: Prisma.ServiceWorkspaceOperationWhereInput = {
    serviceId,
    status: { in: pendingStatuses },
  };
  if (!installed) return where;
  return {
    ...where,
    operation: { notIn: [...WORKSPACE_READS] },
    OR: [
      // Prepared/sent/executing mutations stay reserved even after their deadline.
      { status: { not: 'UNKNOWN' } },
      // Unknown software, Minecraft, restores and future operations require explicit recovery.
      { operation: { notIn: ordinaryFileMutations } },
      // An uncertain ordinary file request may still be executing until its deadline.
      { expiresAt: { gt: now } },
    ],
  };
}
