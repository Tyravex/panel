import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { resolveServiceAccess } from '../services/access/service-access.service';
import { assertDeferredServiceActor } from '../services/access/deferred-actor.policy';
export interface ServiceJobAccess {
  actorId: number;
  ownerId: number | null;
  required: string;
  administrative: boolean;
}
export async function assertServiceJobAccess(
  tx: Prisma.TransactionClient,
  job: { serviceId: string | null; installConfig: unknown },
) {
  const config = job.installConfig as {
    _serviceAccess?: ServiceJobAccess;
  } | null;
  const access = config?._serviceAccess;
  if (!access) return;
  if (
    !job.serviceId ||
    !Number.isSafeInteger(access.actorId) ||
    typeof access.required !== 'string' ||
    typeof access.administrative !== 'boolean'
  )
    throw new ForbiddenException('SERVICE_JOB_ACCESS_INVALID');
  await assertDeferredServiceActor(
    tx,
    access.actorId,
    access.administrative
      ? [
          access.required === 'service:software:manage'
            ? 'service:install:any'
            : 'service:manage:any',
        ]
      : [],
  );
  const current = await resolveServiceAccess(
    tx,
    access.actorId,
    job.serviceId,
    access.required,
    access.administrative,
  );
  if (current.ownerId !== access.ownerId)
    throw new ForbiddenException('SERVICE_JOB_ACCESS_REVOKED');
}
