import { WORKSPACE_READS } from '../workspace/workspace-contract';
import { resolveServiceAccess } from '../access/service-access.service';
import { assertSoftwareIdle } from '../software/operations/software-reservation';
import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import { isApplicationEnvironmentKey } from './service-environment.keys';
import { environmentMetadata } from './service-environment.metadata';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { validateEggManifest } from '@/modules/eggs/egg-manifest.validator';
import type { EggManifest } from '@shared/types';
import {
  nativeArchiveRecipe,
  nativeArchiveEnvironment,
  steamGameRecipe,
  steamGameEnvironment,
} from '@shared/types';
import { resolveEggVariables } from '@/modules/eggs/catalog/egg-catalog-options';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from './service-environment.crypto';

@Injectable()
export class ServiceEnvironmentService {
  constructor(private readonly prisma: PrismaService) {}

  async metadata(serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { egg: true, eggConfiguration: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    const values = decryptServiceEnvironment(
      serviceId,
      service.eggConfiguration?.environmentEncrypted,
    );
    return {
      ...environmentMetadata(
        service.egg?.manifest as unknown as EggManifest | undefined,
        service.eggConfiguration?.profileId,
        values,
      ),
      ...(service.installStatus === 'INSTALLED'
        ? { sourceFileReadable: true }
        : {}),
    };
  }

  async ownedMetadata(actorId: number, serviceId: string) {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:environment:view',
    );
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId },
      include: { egg: true, eggConfiguration: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    const values = decryptServiceEnvironment(
      serviceId,
      service.eggConfiguration?.environmentEncrypted,
    );
    const active = await this.prisma.job.findFirst({
      where: {
        serviceId,
        status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
      },
      select: { id: true },
    });
    const scheduled = await this.prisma.serviceScheduleRun?.count({
      where: { serviceId, status: 'RUNNING' },
    });
    const access = await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:environment:view',
    );
    return {
      ...(service.installStatus === 'INSTALLED'
        ? {
            sourceFileReadable:
              access.permissions.includes('service:files:read') &&
              access.permissions.includes('service:files:secrets'),
          }
        : {}),
      ...environmentMetadata(
        service.egg?.manifest as unknown as EggManifest | undefined,
        service.eggConfiguration?.profileId,
        values,
      ),
      editable:
        access.permissions.includes('service:environment:manage') &&
        !!service.egg &&
        ['DRAFT', 'FAILED', 'INSTALLED'].includes(service.installStatus) &&
        !active &&
        !scheduled,
    };
  }

  updateOwned(actorId: number, serviceId: string, changes: unknown) {
    return this.write(actorId, serviceId, changes, true);
  }

  async update(actorId: number, serviceId: string, changes: unknown) {
    return this.write(actorId, serviceId, changes, false);
  }

  private async write(
    actorId: number,
    serviceId: string,
    changes: unknown,
    ownerOnly: boolean,
  ) {
    if (
      !changes ||
      typeof changes !== 'object' ||
      Array.isArray(changes) ||
      Object.keys(changes).length > 64
    )
      throw new BadRequestException('Expected declared environment values');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({
        where: { id: serviceId },
        include: { egg: true, eggConfiguration: true },
      });
      // Ownership is checked under the row lock, including concurrent ownership transfers.
      if (!service) throw new NotFoundException('Service not found');
      await resolveServiceAccess(
        tx,
        actorId,
        serviceId,
        'service:environment:manage',
        !ownerOnly,
      );
      await assertSoftwareIdle(tx, serviceId);
      await assertScheduleReservation(tx, serviceId);
      if (!['DRAFT', 'FAILED', 'INSTALLED'].includes(service.installStatus))
        throw new ConflictException(
          'Environment is locked during installation',
        );
      if (
        await tx.job.findFirst({
          where: {
            serviceId,
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
          select: { id: true },
        })
      )
        throw new ConflictException(
          'Environment is locked by an active installation',
        );
      if (
        await tx.serviceWorkspaceOperation?.count({
          where: {
            serviceId,
            operation: { notIn: [...WORKSPACE_READS] },
            status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
            expiresAt: { gt: new Date() },
          },
        })
      )
        throw new ConflictException('A workspace operation is active');
      if (!service.egg) throw new BadRequestException('Select an Egg first');
      validateEggManifest(service.egg.manifest);
      const manifest = service.egg.manifest as unknown as EggManifest;
      const allowed = new Set(
        resolveEggVariables(manifest, service.eggConfiguration?.profileId).map(
          (entry) => entry.name,
        ),
      );
      const values = decryptServiceEnvironment(
        serviceId,
        service.eggConfiguration?.environmentEncrypted,
      );
      for (const [name, value] of Object.entries(changes)) {
        if (
          (!allowed.has(name) && !isApplicationEnvironmentKey(name)) ||
          !(value === null || typeof value === 'string') ||
          (typeof value === 'string' &&
            (Buffer.byteLength(value) > 8192 || /[\r\n\0]/.test(value)))
        )
          throw new BadRequestException(
            'Invalid or undeclared environment value',
          );
        if (value === null) delete values[name];
        else if (typeof value === 'string') values[name] = value;
      }
      if (Object.keys(values).length > 64)
        throw new BadRequestException('Too many environment variables');
      const recipe = steamGameRecipe(manifest.id);
      const nativeRecipe = nativeArchiveRecipe(manifest.id);
      if (nativeRecipe) {
        try {
          nativeArchiveEnvironment(nativeRecipe, values);
        } catch {
          throw new BadRequestException('NATIVE_GAME_CONFIGURATION_INVALID');
        }
      }
      if (recipe) {
        try {
          steamGameEnvironment(recipe, values);
        } catch {
          throw new BadRequestException('STEAM_GAME_CONFIGURATION_INVALID');
        }
      }
      if (Buffer.byteLength(JSON.stringify(values)) > 65536)
        throw new BadRequestException('Environment exceeds the allowed size');
      const environmentEncrypted = encryptServiceEnvironment(serviceId, values);
      await tx.serviceEggConfiguration.upsert({
        where: { serviceId },
        create: { serviceId, environmentEncrypted },
        update: { environmentEncrypted },
      });
      await tx.service.update({
        where: { id: serviceId },
        data: { updatedAt: new Date() },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_ENVIRONMENT_UPDATED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { keys: Object.keys(changes) },
        },
      });
      return { configured: Object.keys(values) };
    });
  }
}
