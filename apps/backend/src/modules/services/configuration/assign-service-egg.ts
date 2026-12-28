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
export async function assignEgg(
  prisma: PrismaService,
  serviceId: string,
  userId: number,
  eggId: string,
) {
  return prisma.$transaction(async (tx) => {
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
                filesManifest: service.eggConfiguration.filesManifest,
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
