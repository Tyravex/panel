import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { validateEggManifest } from '../eggs/egg-manifest.validator';
import {
  CreateAdminServiceDto,
  UpdateAdminServiceDto,
} from './dto/admin-service.dto';
import { resolveEggSelection } from '../eggs/catalog/egg-catalog-options';
import type { EggManifest } from '@shared/types';
import { resolveApplicationProject } from './configuration/service-application-project';
import { ServiceGitProjectService } from './configuration/service-git-project.service';
import { assertDomainAllocationChange } from '../domains/policy/domain-allocation-lock';
import { assertSoftwareIdle } from './software/operations/software-reservation';
import { resolveServiceAccess } from './access/service-access.service';

const include = {
  category: true,
  user: { select: { id: true, username: true } },
  egg: true,
} as const;

@Injectable()
export class AdminServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects?: ServiceGitProjectService,
  ) {}

  list(where?: Prisma.ServiceWhereInput) {
    return this.prisma.service.findMany({
      ...(where ? { where } : {}),
      include,
      orderBy: { createdAt: 'desc' },
    });
  }
  async get(id: string) {
    const service = await this.prisma.service.findUnique({
      where: { id },
      include: {
        ...include,
        eggConfiguration: {
          select: {
            profileId: true,
            runtimeVersion: true,
            projectRepositoryUrl: true,
            projectRef: true,
            projectCommit: true,
            projectSubdirectory: true,
            sourceType: true,
          },
        },
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }

  async save(
    actorId: number,
    input: CreateAdminServiceDto | UpdateAdminServiceDto,
    id?: string,
    scope?: { ownerId: number },
  ) {
    if (scope && (!id || actorId !== scope.ownerId))
      throw new BadRequestException('Invalid owner configuration scope');
    if (
      scope &&
      Object.keys(input).some(
        (key) =>
          ![
            'expectedUpdatedAt',
            'sourceType',
            'eggId',
            'profileId',
            'runtimeVersion',
            'projectRepositoryUrl',
            'projectRef',
            'projectSubdirectory',
          ].includes(key),
      )
    )
      throw new BadRequestException('Unsupported owner configuration field');
    // Resolve remote metadata before taking database locks. Persist an immutable commit.
    if (
      input.sourceType &&
      !['FILES', 'APPLICATION', 'GIT'].includes(input.sourceType)
    )
      throw new BadRequestException('Invalid project source');
    const application =
      input.sourceType === 'APPLICATION'
        ? await resolveApplicationProject(
            this.prisma,
            this.projects,
            input,
            id,
            scope?.ownerId,
          )
        : undefined;
    const project =
      application?.project ??
      (input.sourceType !== 'FILES' && input.projectRepositoryUrl
        ? await this.projects?.resolve(
            input.projectRepositoryUrl,
            input.projectRef,
            input.projectSubdirectory ?? '.',
          )
        : undefined);
    if (input.projectRepositoryUrl && !project)
      throw new BadRequestException('Project resolver is unavailable');
    return this.prisma.$transaction(async (tx) => {
      if (id)
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${id} FOR UPDATE`;
      if (id) await assertSoftwareIdle(tx, id);
      const previous = id
        ? await tx.service.findUnique({
            where: { id },
            include: {
              category: true,
              egg: true,
              minecraftConfiguration: true,
              portAllocation: true,
              eggConfiguration: {
                select: {
                  profileId: true,
                  runtimeVersion: true,
                  sourceType: true,
                  filesManifest: true,
                },
              },
            },
          })
        : null;
      if (id && !previous) throw new NotFoundException('Service not found');
      if (scope && id)
        await resolveServiceAccess(tx, actorId, id, 'service:software:manage');
      if (previous && previous.installStatus !== 'DRAFT')
        throw new ConflictException(
          'Only draft service configuration can be edited',
        );
      if (
        previous &&
        'expectedUpdatedAt' in input &&
        input.expectedUpdatedAt &&
        previous.updatedAt.toISOString() !== input.expectedUpdatedAt
      ) {
        throw new ConflictException('Service changed; reload before saving');
      }
      if (
        id &&
        (await tx.job.findFirst({
          where: {
            serviceId: id,
            type: 'INSTALL',
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
          select: { id: true },
        }))
      )
        throw new ConflictException(
          'Service configuration is locked by an active installation',
        );
      const name = input.name?.trim() ?? previous?.name;
      const categoryKey = input.categoryKey ?? previous?.category.key;
      if (!name || name.length > 100 || !categoryKey)
        throw new BadRequestException('Name and category are required');
      const category = await tx.serviceCategory.findUnique({
        where: { key: categoryKey },
      });
      if (!category) throw new BadRequestException('Unknown service category');
      const nodeId =
        input.nodeId !== undefined ? input.nodeId : (previous?.nodeId ?? null);
      if (
        nodeId &&
        !(await tx.node.findUnique({
          where: { id: nodeId },
          select: { id: true },
        }))
      )
        throw new BadRequestException('Unknown node');
      const ownerId =
        !id && 'userId' in input
          ? (input.userId ?? null)
          : (previous?.userId ?? null);
      if (
        ownerId !== null &&
        !(await tx.user.findFirst({
          where: { id: ownerId, isActive: true },
          select: { id: true },
        }))
      ) {
        throw new BadRequestException('Unknown active owner');
      }
      const eggId =
        input.eggId !== undefined ? input.eggId : (previous?.eggId ?? null);
      if (
        previous &&
        ((previous.nodeId ?? null) !== nodeId ||
          (previous.eggId ?? null) !== eggId)
      )
        await assertDomainAllocationChange(tx, previous.id);
      let defaults:
        { memoryMb: number; cpuPercent: number; diskMb: number } | undefined;
      let dockerImage: string | null = null;
      let selection: {
        profileId: string | null;
        runtimeVersion: string | null;
      } | null = null;
      let profileChanged = false;
      if (eggId) {
        const reference = await tx.egg.findUnique({
          where: { id: eggId },
          select: { repositoryId: true },
        });
        if (!reference) throw new BadRequestException('Unknown Egg');
        await tx.$queryRaw`SELECT "id" FROM "EggRepository" WHERE "id" = ${reference.repositoryId} FOR UPDATE`;
        const egg = await tx.egg.findUnique({
          where: { id: eggId },
          include: { repository: true },
        });
        if (!egg || !egg.isEnabled || egg.repository.status !== 'ENABLED') {
          throw new ConflictException(
            'Egg must be enabled and in an enabled repository',
          );
        }
        const validated = validateEggManifest(egg.manifest);
        const manifest = validated.manifest as unknown as {
          category: string;
          runtime: { image: string };
          resources: typeof defaults;
        };
        if (
          manifest.category !== categoryKey ||
          validated.key !== egg.key ||
          validated.version !== egg.version
        ) {
          throw new BadRequestException('Egg is incompatible with the service');
        }
        defaults = manifest.resources;
        const sameEgg = previous?.eggId === eggId;
        const resolved = resolveEggSelection(
          egg.manifest as unknown as EggManifest,
          {
            profileId:
              input.profileId ??
              (sameEgg
                ? (previous?.eggConfiguration?.profileId ?? undefined)
                : undefined),
            runtimeVersion:
              input.runtimeVersion ??
              (sameEgg
                ? (previous?.eggConfiguration?.runtimeVersion ?? undefined)
                : undefined),
          },
        );
        dockerImage = resolved.image.trim();
        if (sameEgg && previous)
          profileChanged =
            resolveEggSelection(egg.manifest as unknown as EggManifest, {
              profileId: previous.eggConfiguration?.profileId ?? undefined,
            }).profileId !== resolved.profileId;
        if ((egg.manifest as unknown as EggManifest).catalog)
          selection = {
            profileId: resolved.profileId,
            runtimeVersion: resolved.runtimeVersion,
          };
      }
      if (
        profileChanged &&
        previous?.eggConfiguration?.sourceType === 'APPLICATION' &&
        !application &&
        !input.sourceType
      )
        throw new BadRequestException('APPLICATION_PROFILE_REQUIRED');
      if (
        application &&
        (application.eggId !== eggId ||
          application.profileId !== selection?.profileId)
      )
        throw new ConflictException('Application selection changed');
      const sourceType =
        input.sourceType ??
        (input.projectRepositoryUrl
          ? 'GIT'
          : (previous?.eggConfiguration?.sourceType ?? 'FILES'));
      if (
        selection &&
        previous?.minecraftConfiguration &&
        input.runtimeVersion &&
        input.runtimeVersion !==
          String(previous.minecraftConfiguration.javaMajor)
      )
        throw new BadRequestException(
          'Use Minecraft configuration to select the Java runtime',
        );
      const resources =
        scope && previous
          ? {
              memoryMb: previous.memoryMb,
              cpuPercent: previous.cpuPercent,
              diskMb: previous.diskMb,
            }
          : {
              memoryMb:
                input.memoryMb ??
                previous?.memoryMb ??
                defaults?.memoryMb ??
                null,
              cpuPercent:
                input.cpuPercent ??
                previous?.cpuPercent ??
                defaults?.cpuPercent ??
                null,
              diskMb:
                input.diskMb ?? previous?.diskMb ?? defaults?.diskMb ?? null,
            };
      for (const [key, value] of Object.entries(resources)) {
        const maximum =
          key === 'memoryMb' ? 1048576 : key === 'cpuPercent' ? 100 : 10485760;
        if (
          value !== null &&
          (!Number.isSafeInteger(value) || value < 1 || value > maximum)
        )
          throw new BadRequestException('Invalid resource limits');
      }
      const data = {
        name,
        categoryId: category.id,
        nodeId,
        eggId,
        dockerImage,
        ...resources,
      };
      const service = id
        ? await tx.service.update({ where: { id }, data, include })
        : await tx.service.create({
            data: { ...data, userId: ownerId, installStatus: 'DRAFT' },
            include,
          });
      if (id && previous && (previous.nodeId ?? null) !== nodeId)
        await tx.nodePortReservation.deleteMany({ where: { serviceId: id } });
      if (id && previous?.eggId !== eggId)
        await tx.serviceEggConfiguration.deleteMany({
          where: { serviceId: id },
        });
      if (
        id &&
        previous?.eggId !== eggId &&
        previous?.egg?.key === 'tyravex.hytale.vanilla'
      ) {
        // Account grants belong to this game, not a future workload reusing the service ID.
        const nextEgg = eggId
          ? await tx.egg.findUnique({
              where: { id: eggId },
              select: { key: true },
            })
          : null;
        if (nextEgg?.key !== previous.egg.key)
          await tx.serviceGameAuthorization.deleteMany({
            where: { serviceId: id },
          });
      }
      if (
        id &&
        previous?.egg &&
        ['tyravex.hytale.vanilla', 'tyravex.sevendaystodie.vanilla'].includes(
          previous.egg.key,
        ) &&
        (previous.eggId !== eggId || previous.nodeId !== nodeId)
      ) {
        await tx.servicePortAllocation.deleteMany({ where: { serviceId: id } });
        await tx.nodePortReservation.deleteMany({
          where: {
            serviceId: id,
            label: {
              in: ['game-udp', 'game-udp-1', 'game-udp-2', 'game-udp-3'],
            },
          },
        });
      }
      if (
        id &&
        previous?.minecraftConfiguration &&
        (previous.eggId !== eggId || previous.nodeId !== nodeId)
      ) {
        await tx.serviceMinecraftConfiguration.deleteMany({
          where: { serviceId: id },
        });
        await tx.servicePortAllocation.deleteMany({ where: { serviceId: id } });
      }
      if (
        id &&
        previous?.portAllocation?.protocol === 'udp' &&
        (previous.eggId !== eggId || previous.nodeId !== nodeId)
      ) {
        await tx.servicePortAllocation.deleteMany({ where: { serviceId: id } });
        await tx.nodePortReservation.deleteMany({
          where: { serviceId: id, label: 'valheim-query' },
        });
      }
      // Credentials belong to the selected application and must never carry across profiles.
      if (profileChanged) {
        await tx.serviceEggConfiguration.updateMany({
          where: { serviceId: service.id },
          data: { environmentEncrypted: null },
        });
      }
      if (selection)
        await tx.serviceEggConfiguration.upsert({
          where: { serviceId: service.id },
          create: { serviceId: service.id, ...selection },
          update: selection,
        });
      if (input.sourceType || previous?.eggConfiguration?.filesManifest) {
        const sourceData = {
          sourceType,
          ...(previous?.eggConfiguration?.filesManifest
            ? {
                filesManifest: previous.eggConfiguration
                  .filesManifest as Prisma.InputJsonValue,
              }
            : {}),
          ...(sourceType === 'FILES'
            ? {
                projectRepositoryUrl: null,
                projectRef: null,
                projectCommit: null,
                projectSubdirectory: null,
              }
            : {}),
        };
        await tx.serviceEggConfiguration.upsert({
          where: { serviceId: service.id },
          create: { serviceId: service.id, ...sourceData },
          update: sourceData,
        });
      }
      if (project) {
        const projectData = {
          sourceType,
          projectRepositoryUrl: project.repositoryUrl,
          projectRef: project.reference,
          projectCommit: project.commit,
          projectSubdirectory: project.subdirectory,
        };
        await tx.serviceEggConfiguration.upsert({
          where: { serviceId: service.id },
          create: { serviceId: service.id, ...projectData },
          update: projectData,
        });
      }
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: scope
            ? 'SERVICE_CONFIGURATION_UPDATED'
            : id
              ? 'SERVICE_UPDATED'
              : 'SERVICE_CREATED',
          targetType: 'SERVICE',
          targetId: service.id,
          metadata: { eggId, categoryKey, nodeId },
        },
      });
      return { ...service, eggConfiguration: selection };
    });
  }
}
