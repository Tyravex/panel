import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { personalServiceScope } from './access/personal-service-scope';
import { resolveServiceAccess } from './access/service-access.service';
import { assignEgg } from './configuration/assign-service-egg';
import { prepareInstall } from './installation/prepare-service-installation';
import { ServiceMembersService } from './members/service-members.service';
import {
  serviceSummarySelect,
  toServiceSummary,
} from './projections/service-summary';

import { PrismaService } from '@/prisma/prisma.service';
import { SERVICE_PERMISSIONS } from '@shared/types';

import { CreateServiceDto } from './dto/create-service.dto';
import {
  SetServiceMemberDto,
  UpdateServiceMemberDto,
} from './dto/service-member.dto';
import { SetServiceOwnerDto } from './dto/set-service-owner.dto';

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly members?: ServiceMembersService,
  ) {}

  async getUserServices(userId: number) {
    const rows = await this.prisma.service.findMany({
      where: personalServiceScope(userId),
      select: {
        ...serviceSummarySelect,
        members: { where: { userId }, select: { permissions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => {
      const access = {
        serviceId: row.id,
        ownerId: row.userId,
        isOwner: row.userId === userId,
        permissions:
          row.userId === userId
            ? [...SERVICE_PERMISSIONS]
            : SERVICE_PERMISSIONS.filter((key) =>
                row.members[0]?.permissions.includes(key),
              ),
      };
      return { ...toServiceSummary(row, access), access };
    });
  }

  async getUserService(serviceId: string, userId: number) {
    await resolveServiceAccess(this.prisma, userId, serviceId, 'service:view');
    const row = await this.prisma.service.findFirst({
      where: { id: serviceId },
      select: serviceSummarySelect,
    });
    if (!row) throw new NotFoundException('Service not found');
    const access = await resolveServiceAccess(
      this.prisma,
      userId,
      serviceId,
      'service:view',
    );
    return { ...toServiceSummary(row, access), access };
  }

  async getAllServices() {
    const rows = await this.prisma.service.findMany({
      select: {
        ...serviceSummarySelect,
        user: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({ ...toServiceSummary(row), user: row.user }));
  }

  async getAvailableEggs() {
    return this.prisma.egg.findMany({
      where: {
        isEnabled: true,
        repository: {
          status: 'ENABLED',
        },
      },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        version: true,
        manifest: true,
        repository: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ name: 'asc' }, { version: 'desc' }],
    });
  }
  async getAvailableEggsForService(actorId: number, serviceId: string) {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:software:view',
    );
    const eggs = await this.getAvailableEggs();
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:software:view',
    );
    return eggs;
  }

  async assignEgg(serviceId: string, userId: number, eggId: string) {
    return assignEgg(this.prisma, serviceId, userId, eggId);
  }

  async prepareInstall(
    serviceId: string,
    userId: number,
    administrative = false,
  ) {
    return prepareInstall(this.prisma, serviceId, userId, administrative);
  }

  async createService(actorId: number, dto: CreateServiceDto) {
    const name = dto.name.trim();
    const categoryKey = dto.categoryKey.trim();

    if (!name || !categoryKey) {
      throw new BadRequestException('Name and category are required');
    }

    const category = await this.prisma.serviceCategory.findUnique({
      where: { key: categoryKey },
      select: { id: true },
    });

    if (!category) {
      throw new BadRequestException('Unknown service category');
    }

    if (dto.nodeId !== undefined) {
      const node = await this.prisma.node.findUnique({
        where: { id: dto.nodeId },
        select: { id: true },
      });

      if (!node) {
        throw new BadRequestException('Unknown node');
      }
    }

    const ownerId = dto.userId ?? null;

    if (ownerId !== null) {
      await this.assertActiveUser(ownerId);
    }

    // Persist the draft and audit record atomically.
    // No Docker operation runs here.
    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.create({
        data: {
          name,
          userId: ownerId,
          categoryId: category.id,
          nodeId: dto.nodeId,
          memoryMb: dto.memoryMb,
          cpuPercent: dto.cpuPercent,
          diskMb: dto.diskMb,
          installStatus: 'DRAFT',
        },
        select: {
          id: true,
          name: true,
          userId: true,
          categoryId: true,
          nodeId: true,
          memoryMb: true,
          cpuPercent: true,
          diskMb: true,
          installStatus: true,
          createdAt: true,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_CREATED',
          targetType: 'SERVICE',
          targetId: service.id,
          metadata: { ownerId, categoryKey },
        },
      });

      return service;
    });
  }

  async setOwner(serviceId: string, actorId: number, dto: SetServiceOwnerDto) {
    if (
      !Object.prototype.hasOwnProperty.call(dto, 'userId') ||
      dto.userId === undefined
    ) {
      throw new BadRequestException('userId is required (number or null)');
    }

    const ownerId = dto.userId;

    if (ownerId !== null) {
      if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
        throw new BadRequestException('Invalid owner ID');
      }

      await this.assertActiveUser(ownerId);
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialize owner transfers with membership mutations.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Service"
        WHERE "id" = ${serviceId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Service not found');
      }

      const existing = await tx.service.findUnique({
        where: { id: serviceId },
        select: { id: true, userId: true },
      });

      if (!existing) {
        throw new NotFoundException('Service not found');
      }

      if (existing.userId === ownerId) {
        return existing;
      }

      const updated = await tx.service.update({
        where: { id: serviceId },
        data: { userId: ownerId },
        select: { id: true, userId: true },
      });

      if (ownerId !== null) {
        await tx.serviceMember.deleteMany({
          where: { serviceId, userId: ownerId },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_OWNER_CHANGED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: {
            previousOwnerId: existing.userId,
            ownerId,
          },
        },
      });

      return updated;
    });
  }

  private async assertActiveUser(userId: number): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('Active user not found');
    }
  }

  async getMembers(serviceId: string, actorId: number) {
    return (this.members ?? new ServiceMembersService(this.prisma)).list(
      actorId,
      serviceId,
    );
  }
  async addMember(
    serviceId: string,
    actorId: number,
    dto: SetServiceMemberDto,
  ) {
    return (this.members ?? new ServiceMembersService(this.prisma)).add(
      actorId,
      serviceId,
      dto.userId,
      dto.permissions,
    );
  }
  async updateMember(
    serviceId: string,
    actorId: number,
    userId: number,
    dto: UpdateServiceMemberDto,
  ) {
    return (this.members ?? new ServiceMembersService(this.prisma)).update(
      actorId,
      serviceId,
      userId,
      dto.permissions,
    );
  }
  async removeMember(serviceId: string, actorId: number, userId: number) {
    return (this.members ?? new ServiceMembersService(this.prisma)).remove(
      actorId,
      serviceId,
      userId,
    );
  }
}
