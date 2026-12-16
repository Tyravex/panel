import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { SERVICE_PERMISSIONS, type ServiceAccessSummary } from '@shared/types';
import type { Prisma } from '@prisma/client';

export type AccessDatabase = Pick<
  Prisma.TransactionClient,
  'service' | 'serviceMember'
>;

/** Never cache authorization: grants may be revoked while an agent request is pending. */
export async function resolveServiceAccess(
  db: AccessDatabase,
  actorId: number,
  serviceId: string,
  required: string | readonly string[] = 'service:view',
  // Only callers that already passed administrative guards may bypass membership checks.
  administrative = false,
): Promise<ServiceAccessSummary> {
  const service = await db.service.findUnique({
    where: { id: serviceId },
    select: { userId: true },
  });
  if (!service) throw new NotFoundException('Service not found');
  if (service.userId === null && !administrative)
    throw new NotFoundException('Service not found');
  const isOwner = service.userId === actorId;
  const membership =
    !isOwner && !administrative
      ? await db.serviceMember.findUnique({
          where: { serviceId_userId: { serviceId, userId: actorId } },
          select: { permissions: true, user: { select: { isActive: true } } },
        })
      : null;
  // Hide existence from non-members; an existing member missing a specific grant receives 403 below.
  if (!isOwner && !administrative && (!membership || !membership.user.isActive))
    throw new NotFoundException('Service not found');
  const permissions =
    isOwner || administrative
      ? [...SERVICE_PERMISSIONS]
      : SERVICE_PERMISSIONS.filter((key) =>
          membership!.permissions.includes(key),
        );
  // Compound actions require every grant; service:view alone does not unlock other modules.
  const requested = typeof required === 'string' ? [required] : required;
  if (!requested.every((key) => permissions.includes(key as never)))
    throw new ForbiddenException('SERVICE_PERMISSION_REQUIRED');
  return { serviceId, ownerId: service.userId, isOwner, permissions };
}

@Injectable()
export class ServiceAccessService {
  constructor(private readonly prisma: PrismaService) {}
  require(
    actorId: number,
    serviceId: string,
    required: string | readonly string[],
    options: { administrative?: boolean } = {},
    tx?: AccessDatabase,
  ) {
    return resolveServiceAccess(
      tx ?? this.prisma,
      actorId,
      serviceId,
      required,
      options.administrative,
    );
  }
  resolve(actorId: number, serviceId: string, tx?: AccessDatabase) {
    return resolveServiceAccess(
      tx ?? this.prisma,
      actorId,
      serviceId,
      [],
      false,
    );
  }
}
