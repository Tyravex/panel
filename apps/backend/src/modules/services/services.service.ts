import {
  serviceSummarySelect,
  toServiceSummary,
} from './projections/service-summary';
import { ServiceMembersService } from './members/service-members.service';
import { resolveServiceAccess } from './access/service-access.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';

import { PrismaService } from '@/prisma/prisma.service';
import { validateEggManifest } from '../eggs/egg-manifest.validator';
import { resolveEggSelection } from '../eggs/catalog/egg-catalog-options';
import type { Prisma } from '@prisma/client';
import { SERVICE_PERMISSIONS, type EggManifest } from '@shared/types';

import { CreateServiceDto } from './dto/create-service.dto';
import { SetServiceOwnerDto } from './dto/set-service-owner.dto';
import {
  SetServiceMemberDto,
  UpdateServiceMemberDto,
} from './dto/service-member.dto';

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly members?: ServiceMembersService,
  ) {}

  async getUserServices(userId: number) {
    const rows = await this.prisma.service.findMany({
      where: {
        OR: [
          { userId },
          {
            userId: { not: null },
            members: { some: { userId, permissions: { has: 'service:view' } } },
          },
        ],
      },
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
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Service"
        WHERE "id" = ${serviceId}
          AND "userId" = ${userId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Service not found');
      }

      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: {
          id: true,
          eggId: true,
          eggConfiguration: { select: { filesManifest: true } },
          installStatus: true,
          category: {
            select: { key: true },
          },
        },
      });

      if (!service) {
        throw new NotFoundException('Service not found');
      }

      if (service.installStatus !== 'DRAFT') {
        throw new ConflictException(
          'Egg can only be assigned to a draft service',
        );
      }

      if (
        await tx.job.findFirst({
          where: {
            serviceId,
            type: 'INSTALL',
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
          select: { id: true },
        })
      ) {
        throw new ConflictException(
          'Service configuration is locked by an active installation',
        );
      }

      const eggReference = await tx.egg.findUnique({
        where: { id: eggId },
        select: { repositoryId: true },
      });

      if (!eggReference) {
        throw new NotFoundException('Egg not found');
      }

      // Coordinate with repository status changes.
      const repositoryLock = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "EggRepository"
        WHERE "id" = ${eggReference.repositoryId}
        FOR UPDATE
      `;

      if (repositoryLock.length === 0) {
        throw new NotFoundException('Egg repository not found');
      }

      const egg = await tx.egg.findUnique({
        where: { id: eggId },
        select: {
          id: true,
          key: true,
          name: true,
          version: true,
          isEnabled: true,
          approvalStatus: true,
          manifest: true,
          repository: {
            select: {
              status: true,
            },
          },
        },
      });

      if (!egg) {
        throw new NotFoundException('Egg not found');
      }

      // Validate availability before assignment or installation.

      if (!egg.isEnabled || egg.repository.status !== 'ENABLED') {
        throw new ConflictException('Egg or its repository is disabled');
      }

      const manifest = egg.manifest;
      validateEggManifest(manifest);
      const selection = resolveEggSelection(manifest as unknown as EggManifest);

      if (
        typeof manifest !== 'object' ||
        manifest === null ||
        Array.isArray(manifest) ||
        !('category' in manifest) ||
        manifest.category !== service.category.key
      ) {
        throw new BadRequestException(
          'Egg category does not match service category',
        );
      }

      if (service.eggId === egg.id) {
        return {
          serviceId: service.id,
          eggId: egg.id,
          egg: {
            id: egg.id,
            key: egg.key,
            name: egg.name,
            version: egg.version,
          },
        };
      }

      const updated = await tx.service.update({
        where: { id: serviceId },
        data: { eggId: egg.id, dockerImage: selection.image },
        select: {
          id: true,
          eggId: true,
        },
      });

      // An Egg replacement must not reuse the previous application's source or secrets.
      await tx.serviceEggConfiguration.deleteMany({ where: { serviceId } });
      if ((manifest as unknown as EggManifest).catalog)
        await tx.serviceEggConfiguration.create({
          data: {
            serviceId,
            profileId: selection.profileId,
            runtimeVersion: selection.runtimeVersion,
            ...(service.eggConfiguration?.filesManifest
              ? {
                  filesManifest: service.eggConfiguration
                    .filesManifest as Prisma.InputJsonValue,
                }
              : {}),
          },
        });

      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'SERVICE_EGG_ASSIGNED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: {
            previousEggId: service.eggId,
            eggId: egg.id,
          },
        },
      });

      return {
        serviceId: updated.id,
        eggId: updated.eggId,
        egg: {
          id: egg.id,
          key: egg.key,
          name: egg.name,
          version: egg.version,
        },
      };
    });
  }

  async prepareInstall(
    serviceId: string,
    userId: number,
    administrative = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // Prevent concurrent changes to the same service.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Service"
        WHERE "id" = ${serviceId}
          AND (${administrative} = true OR "userId" = ${userId})
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException('Service not found');
      }

      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: {
          id: true,
          eggId: true,
          dockerImage: true,
          eggConfiguration: {
            select: { profileId: true, runtimeVersion: true },
          },
          installStatus: true,
          category: {
            select: { key: true },
          },
        },
      });

      if (!service) {
        throw new NotFoundException('Service not found');
      }

      if (
        service.installStatus !== 'DRAFT' &&
        service.installStatus !== 'FAILED'
      ) {
        throw new ConflictException(
          'Service is not ready for installation preparation',
        );
      }

      if (!service.eggId) {
        throw new BadRequestException('Service has no assigned egg');
      }

      const eggReference = await tx.egg.findUnique({
        where: { id: service.eggId },
        select: { repositoryId: true },
      });

      if (!eggReference) {
        throw new NotFoundException('Egg not found');
      }

      // Use the same lock order as egg assignment and job creation:
      // Service -> EggRepository.
      const repositoryLock = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "EggRepository"
        WHERE "id" = ${eggReference.repositoryId}
        FOR UPDATE
      `;

      if (repositoryLock.length === 0) {
        throw new NotFoundException('Egg repository not found');
      }

      const egg = await tx.egg.findUnique({
        where: { id: service.eggId },
        select: {
          id: true,
          key: true,
          version: true,
          isEnabled: true,
          approvalStatus: true,
          manifest: true,
          repository: {
            select: { status: true },
          },
        },
      });

      if (!egg) {
        throw new NotFoundException('Egg not found');
      }

      // Reject unapproved definitions before they can be assigned or installed.

      if (!egg.isEnabled || egg.repository.status !== 'ENABLED') {
        throw new ConflictException('Egg or its repository is disabled');
      }

      // Revalidate stored data before using it as runtime configuration.
      const validated = validateEggManifest(egg.manifest);

      const manifest = validated.manifest as {
        category: string;
        runtime: {
          image: string;
          startup: string;
        };
      };

      if (manifest.category !== service.category.key) {
        throw new BadRequestException(
          'Egg category does not match service category',
        );
      }

      if (validated.key !== egg.key || validated.version !== egg.version) {
        throw new BadRequestException(
          'Egg metadata does not match its manifest',
        );
      }

      const image = resolveEggSelection(
        egg.manifest as unknown as EggManifest,
        {
          profileId: service.eggConfiguration?.profileId ?? undefined,
          runtimeVersion: service.eggConfiguration?.runtimeVersion ?? undefined,
        },
      ).image.trim();

      const existingJob = await tx.job.findFirst({
        where: {
          serviceId,
          type: 'INSTALL',
          status: {
            in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'],
          },
        },
        select: { id: true },
      });

      if (existingJob) {
        throw new ConflictException('An installation job already exists');
      }

      // Idempotent preparation: avoid unnecessary writes and audit logs.
      if (service.dockerImage === image) {
        return {
          serviceId: service.id,
          eggId: egg.id,
          eggVersion: egg.version,
          dockerImage: image,
          prepared: true,
          changed: false,
        };
      }

      await tx.service.update({
        where: { id: serviceId },
        data: { dockerImage: image },
      });

      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'SERVICE_INSTALL_PREPARED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: {
            eggId: egg.id,
            eggVersion: egg.version,
            dockerImage: image,
          },
        },
      });

      return {
        serviceId: service.id,
        eggId: egg.id,
        eggVersion: egg.version,
        dockerImage: image,
        prepared: true,
        changed: true,
      };
    });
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
