import type { StoredDelegatedWorkspaceAccess } from '@/modules/plugins/sdk/backend-plugin';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { ForbiddenException } from '@nestjs/common';
import {
  administrativeWorkspacePermissions,
  assertDeferredServiceActor,
} from '../access/deferred-actor.policy';
import { resolveServiceAccess } from '../access/service-access.service';
import { decryptServiceEnvironment } from '../configuration/service-environment.crypto';
import { decodeWorkspaceArguments } from './workspace-arguments';

/** Revalidates the original actor and owner at the deferred operation boundary. */
export function readDelegatedWorkspaceContext(
  plugins: PluginRuntimeService,
  row: {
    serviceId: string;
    requestEncrypted: string | null;
  },
): StoredDelegatedWorkspaceAccess | undefined {
  const envelope = decryptServiceEnvironment(
    `workspace:${row.serviceId}`,
    row.requestEncrypted,
  );
  return plugins.restoreWorkspace(envelope);
}

/** Revalidates the original actor and owner at the deferred operation boundary. */
export async function authorizeWorkspaceMember(
  db: import('../access/service-access.service').AccessDatabase &
    Pick<import('@prisma/client').Prisma.TransactionClient, 'user'>,
  row: {
    actorId: number;
    serviceId: string;
    administrative: boolean;
    operation: string;
    requestEncrypted: string | null;
  },
  currentOwnerId: number | null,
) {
  const envelope = decryptServiceEnvironment(
    `workspace:${row.serviceId}`,
    row.requestEncrypted,
  );
  const stored = envelope.access;
  const context = stored
    ? (JSON.parse(stored) as {
        ownerId?: number;
        required?: unknown;
        administrativeRequired?: unknown;
      })
    : undefined;
  const globalRequired = row.administrative
    ? (context?.administrativeRequired ??
      administrativeWorkspacePermissions(
        row.operation,
        decodeWorkspaceArguments(envelope.payload),
      ))
    : [];
  if (
    !Array.isArray(globalRequired) ||
    globalRequired.some((key) => typeof key !== 'string') ||
    (row.administrative && !globalRequired.length)
  )
    throw new ForbiddenException('SERVICE_ACTOR_ACCESS_REVOKED');
  await assertDeferredServiceActor(db, row.actorId, globalRequired as string[]);
  if (!stored) {
    // Requests created before scoped access may only be completed by their owner.
    if (!row.administrative && row.actorId !== currentOwnerId)
      throw new ForbiddenException('Workspace ownership changed');
    return;
  }
  if (
    !context ||
    context.ownerId !== currentOwnerId ||
    !Array.isArray(context.required) ||
    context.required.some((key) => typeof key !== 'string')
  )
    throw new ForbiddenException('Workspace ownership changed');
  await resolveServiceAccess(
    db,
    row.actorId,
    row.serviceId,
    context.required as string[],
    row.administrative,
  );
}
