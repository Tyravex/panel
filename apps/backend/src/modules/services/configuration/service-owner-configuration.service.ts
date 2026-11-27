import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { EggManifest } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AdminServicesService } from '../admin-services.service';
import { OwnerServiceConfigurationDto } from '../dto/owner-service-configuration.dto';

@Injectable()
export class ServiceOwnerConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: AdminServicesService,
  ) {}
  async get(ownerId: number, id: string) {
    const service = await this.prisma.service.findFirst({
      where: { id, userId: ownerId },
      select: {
        id: true,
        name: true,
        description: true,
        installStatus: true,
        updatedAt: true,
        dockerImage: true,
        memoryMb: true,
        cpuPercent: true,
        diskMb: true,
        category: { select: { name: true, key: true } },
        node: { select: { id: true, name: true } },
        egg: {
          select: {
            id: true,
            key: true,
            name: true,
            version: true,
            manifest: true,
          },
        },
        eggConfiguration: {
          select: {
            sourceType: true,
            profileId: true,
            runtimeVersion: true,
            projectRepositoryUrl: true,
            projectRef: true,
            projectCommit: true,
            projectSubdirectory: true,
          },
        },
        jobs: {
          where: {
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    const { jobs, egg, ...safe } = service;
    return {
      ...safe,
      editable: service.installStatus === 'DRAFT' && jobs.length === 0,
      egg: egg
        ? {
            id: egg.id,
            key: egg.key,
            name: egg.name,
            version: egg.version,
            catalog: (egg.manifest as unknown as EggManifest).catalog ?? null,
          }
        : null,
    };
  }
  async update(
    ownerId: number,
    id: string,
    input: OwnerServiceConfigurationDto,
  ) {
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
    const current = await this.get(ownerId, id);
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
    return this.get(ownerId, id);
  }
}
