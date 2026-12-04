import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { EggManifest } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AdminServicesService } from '../admin-services.service';
import { OwnerServiceConfigurationDto } from '../dto/owner-service-configuration.dto';
import { resolveServiceAccess } from '../access/service-access.service';

@Injectable()
export class ServiceOwnerConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: AdminServicesService,
  ) {}
  async get(ownerId: number, id: string) {
    return this.read(ownerId, id, 'service:settings:view');
  }
  async software(ownerId: number, id: string) {
    return this.read(ownerId, id, 'service:software:view');
  }
  private async read(ownerId: number, id: string, required: string) {
    const access = await resolveServiceAccess(
      this.prisma,
      ownerId,
      id,
      required,
    );
    let software = access.permissions.includes('service:software:view'),
      settings = access.permissions.includes('service:settings:view'),
      resources = access.permissions.includes('service:resources:view'),
      network = access.permissions.includes('service:network:view');
    const service = await this.prisma.service.findFirst({
      where: { id },
      select: {
        id: true,
        name: true,
        description: settings,
        installStatus: true,
        updatedAt: true,
        dockerImage: software,
        memoryMb: resources,
        cpuPercent: resources,
        diskMb: resources,
        category: { select: { name: true, key: true } },
        node: network ? { select: { id: true, name: true } } : false,
        egg: software
          ? {
              select: {
                id: true,
                key: true,
                name: true,
                version: true,
                manifest: true,
              },
            }
          : false,
        eggConfiguration: software
          ? {
              select: {
                sourceType: true,
                profileId: true,
                runtimeVersion: true,
                projectRepositoryUrl: true,
                projectRef: true,
                projectCommit: true,
                projectSubdirectory: true,
              },
            }
          : false,
        jobs: software
          ? {
              where: {
                status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
              },
              select: { id: true },
              take: 1,
            }
          : false,
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    const currentAccess = await resolveServiceAccess(
      this.prisma,
      ownerId,
      id,
      required,
    );
    software &&= currentAccess.permissions.includes('service:software:view');
    settings &&= currentAccess.permissions.includes('service:settings:view');
    resources &&= currentAccess.permissions.includes('service:resources:view');
    network &&= currentAccess.permissions.includes('service:network:view');
    const { jobs, egg } = service;
    return {
      id: service.id,
      name: service.name,
      category: service.category,
      installStatus: service.installStatus,
      updatedAt: service.updatedAt,
      access: currentAccess,
      ...(settings ? { description: service.description } : {}),
      ...(resources
        ? {
            memoryMb: service.memoryMb,
            cpuPercent: service.cpuPercent,
            diskMb: service.diskMb,
          }
        : {}),
      ...(network ? { node: service.node } : {}),
      editable:
        software &&
        currentAccess.permissions.includes('service:software:manage') &&
        service.installStatus === 'DRAFT' &&
        jobs.length === 0,
      ...(software
        ? {
            dockerImage: service.dockerImage,
            eggConfiguration: service.eggConfiguration,
            egg: egg
              ? {
                  id: egg.id,
                  key: egg.key,
                  name: egg.name,
                  version: egg.version,
                  catalog:
                    (egg.manifest as unknown as EggManifest).catalog ?? null,
                }
              : null,
          }
        : {}),
    };
  }
  async update(
    ownerId: number,
    id: string,
    input: OwnerServiceConfigurationDto,
  ) {
    await resolveServiceAccess(this.prisma, ownerId, id, [
      'service:software:view',
      'service:software:manage',
    ]);
    if (
      typeof input.expectedUpdatedAt !== 'string' ||
      Number.isNaN(Date.parse(input.expectedUpdatedAt))
    )
      throw new BadRequestException(
        'Expected configuration revision is required',
      );
    const allowed = [
      'expectedUpdatedAt',
      'eggId',
      'sourceType',
      'projectRepositoryUrl',
      'projectRef',
      'projectSubdirectory',
      'profileId',
      'runtimeVersion',
    ];
    if (Object.keys(input).some((key) => !allowed.includes(key)))
      throw new BadRequestException('Unsupported owner configuration field');
    // Reject foreign services before resolving remote Git metadata; save rechecks ownership under lock.
    const current = await this.software(ownerId, id);
    const sameEgg = !input.eggId || input.eggId === current.egg?.id;
    const projectChanged =
      input.sourceType !== 'FILES' &&
      input.sourceType !== 'APPLICATION' &&
      ['projectRepositoryUrl', 'projectRef', 'projectSubdirectory'].some(
        (key) => input[key as keyof OwnerServiceConfigurationDto] !== undefined,
      );
    const project = projectChanged
      ? {
          projectRepositoryUrl:
            input.projectRepositoryUrl ??
            (sameEgg
              ? current.eggConfiguration?.projectRepositoryUrl
              : undefined) ??
            '',
          projectRef:
            input.projectRef ??
            (sameEgg ? current.eggConfiguration?.projectRef : undefined) ??
            '',
          projectSubdirectory:
            input.projectSubdirectory ??
            (sameEgg
              ? current.eggConfiguration?.projectSubdirectory
              : undefined) ??
            '.',
        }
      : {};
    if (projectChanged && !project.projectRepositoryUrl?.trim())
      throw new BadRequestException('PUBLIC_GIT_PROJECT_REQUIRED');
    await this.admin.save(
      ownerId,
      {
        expectedUpdatedAt: input.expectedUpdatedAt,
        eggId: input.eggId,
        sourceType: input.sourceType,
        profileId: input.profileId,
        runtimeVersion: input.runtimeVersion,
        ...project,
      },
      id,
      { ownerId },
    );
    return this.software(ownerId, id);
  }
}
