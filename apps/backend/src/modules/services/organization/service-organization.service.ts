import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  defaultServiceOrganization,
  type ServiceOrganizationData,
  type ServiceOrganizationSnapshot,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { personalServiceScope } from '../access/personal-service-scope';
import {
  normalizeOrganization,
  visibleOrganization,
} from './service-organization.policy';
import { SaveServiceOrganizationDto } from './service-organization.dto';

@Injectable()
export class ServiceOrganizationService {
  constructor(private readonly prisma: PrismaService) {}
  private async allowedIds(userId: number) {
    const services = await this.prisma.service.findMany({
      where: personalServiceScope(userId),
      select: { id: true },
    });
    return new Set(services.map((service) => service.id));
  }
  async get(userId: number): Promise<ServiceOrganizationSnapshot> {
    const [record, allowed] = await Promise.all([
      this.prisma.userServiceOrganization.findUnique({ where: { userId } }),
      this.allowedIds(userId),
    ]);
    if (!record) return defaultServiceOrganization();
    return {
      revision: record.revision,
      data: visibleOrganization(
        record.data as unknown as ServiceOrganizationData,
        allowed,
      ),
    };
  }
  async save(
    userId: number,
    input: SaveServiceOrganizationDto,
  ): Promise<ServiceOrganizationSnapshot> {
    const data = normalizeOrganization(input.data);
    const allowed = await this.allowedIds(userId);
    if (
      [...data.order, ...data.groups.flatMap((group) => group.serviceIds)].some(
        (id) => !allowed.has(id),
      )
    ) {
      throw new ForbiddenException('SERVICE_ORGANIZATION_ACCESS_CHANGED');
    }
    try {
      // Revision comparison and write share one transaction: another tab cannot silently overwrite this layout.
      const record = await this.prisma.$transaction(async (tx) => {
        const json = JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
        if (input.revision === 0)
          return tx.userServiceOrganization.create({
            data: { userId, data: json },
          });
        const changed = await tx.userServiceOrganization.updateMany({
          where: { userId, revision: input.revision },
          data: { data: json, revision: { increment: 1 } },
        });
        if (changed.count !== 1)
          throw new ConflictException('SERVICE_ORGANIZATION_CONFLICT');
        return tx.userServiceOrganization.findUniqueOrThrow({
          where: { userId },
        });
      });
      return {
        revision: record.revision,
        data: visibleOrganization(
          record.data as unknown as ServiceOrganizationData,
          allowed,
        ),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('SERVICE_ORGANIZATION_CONFLICT');
      throw error;
    }
  }
}
