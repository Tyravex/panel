import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { type EggManifest } from '@shared/types';
import { resolveEggSelection } from '../../eggs/catalog/egg-catalog-options';
import { validateEggManifest } from '../../eggs/egg-manifest.validator';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function prepareInstall(
  prisma: PrismaService,
  serviceId: string,
  userId: number,
  administrative = false,
) {
  return prisma.$transaction(async (tx) => {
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

    // Recheck availability inside the repository lock before preparing installation.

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
      throw new BadRequestException('Egg metadata does not match its manifest');
    }

    const image = resolveEggSelection(egg.manifest as unknown as EggManifest, {
      profileId: service.eggConfiguration?.profileId ?? undefined,
      runtimeVersion: service.eggConfiguration?.runtimeVersion ?? undefined,
    }).image.trim();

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
