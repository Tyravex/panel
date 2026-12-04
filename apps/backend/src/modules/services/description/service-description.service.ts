import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ServiceDescriptionInput,
  ServiceDescriptionResult,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';

@Injectable()
export class ServiceDescriptionService {
  constructor(private readonly prisma: PrismaService) {}
  async update(
    actorId: number,
    serviceId: string,
    input: ServiceDescriptionInput,
    administrative = false,
  ): Promise<ServiceDescriptionResult> {
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).sort().join(',') !== 'description,expectedUpdatedAt' ||
      typeof input.description !== 'string' ||
      input.description.length > 1000 ||
      Array.from(input.description).some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 && ![9, 10, 13].includes(code);
      }) ||
      typeof input.expectedUpdatedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T/.test(input.expectedUpdatedAt) ||
      !Number.isFinite(Date.parse(input.expectedUpdatedAt))
    )
      throw new BadRequestException('SERVICE_DESCRIPTION_INVALID');
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Service" WHERE "id"=${serviceId} FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Service not found');
      await resolveServiceAccess(
        tx,
        actorId,
        serviceId,
        'service:settings:update',
        administrative,
      );
      const current = await tx.service.findUniqueOrThrow({
        where: { id: serviceId },
        select: { id: true, description: true, updatedAt: true },
      });
      if (current.updatedAt.getTime() !== Date.parse(input.expectedUpdatedAt))
        throw new ConflictException('SERVICE_DESCRIPTION_CONFLICT');
      const description =
        input.description.replace(/\r\n?/g, '\n').trim() || null;
      if (description === current.description)
        return { ...current, updatedAt: current.updatedAt.toISOString() };
      const next = await tx.service.update({
        where: { id: serviceId },
        data: {
          description,
          updatedAt: new Date(
            Math.max(Date.now(), current.updatedAt.getTime() + 1),
          ),
        },
        select: { id: true, description: true, updatedAt: true },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_UPDATED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { fields: ['description'] },
        },
      });
      return { ...next, updatedAt: next.updatedAt.toISOString() };
    });
  }
}
