import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { serviceWebLinks, type ServicePresentationResult } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';

@Injectable()
export class ServicePresentationService {
  constructor(private readonly prisma: PrismaService) {}
  async read(
    actorId: number,
    id: string,
    admin = false,
  ): Promise<ServicePresentationResult> {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      id,
      'service:settings:view',
      admin,
    );
    const service = await this.prisma.service.findFirst({
      where: { id },
      select: {
        id: true,
        updatedAt: true,
        presentation: { select: { links: true } },
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    await resolveServiceAccess(
      this.prisma,
      actorId,
      id,
      'service:settings:view',
      admin,
    );
    return {
      id: service.id,
      links: serviceWebLinks(service.presentation?.links ?? []) ?? [],
      updatedAt: service.updatedAt.toISOString(),
    };
  }
  async update(
    actorId: number,
    id: string,
    input: unknown,
    admin = false,
  ): Promise<ServicePresentationResult> {
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).sort().join(',') !== 'expectedUpdatedAt,links'
    )
      throw new BadRequestException('SERVICE_LINKS_INVALID');
    const value = input as { links: unknown; expectedUpdatedAt: unknown };
    const links = serviceWebLinks(value.links);
    if (
      !links ||
      typeof value.expectedUpdatedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T/.test(value.expectedUpdatedAt) ||
      !Number.isFinite(Date.parse(value.expectedUpdatedAt))
    )
      throw new BadRequestException('SERVICE_LINKS_INVALID');
    const expected = Date.parse(value.expectedUpdatedAt);
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Service not found');
      await resolveServiceAccess(
        tx,
        actorId,
        id,
        'service:settings:update',
        admin,
      );
      const current = await tx.service.findUniqueOrThrow({
        where: { id },
        select: { updatedAt: true },
      });
      if (current.updatedAt.getTime() !== expected)
        throw new ConflictException('SERVICE_LINKS_CONFLICT');
      await tx.servicePresentation.upsert({
        where: { serviceId: id },
        create: { serviceId: id, links: links.map((link) => ({ ...link })) },
        update: { links: links.map((link) => ({ ...link })) },
      });
      const next = await tx.service.update({
        where: { id },
        data: { updatedAt: new Date(Math.max(Date.now(), expected + 1)) },
        select: { updatedAt: true },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_UPDATED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: { fields: ['presentation.links'] },
        },
      });
      return { id, links, updatedAt: next.updatedAt.toISOString() };
    });
  }
}
