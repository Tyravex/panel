import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { EggManifest, EggServiceUpdateResult } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import {
  resolveEggSelection,
  resolveEggVariables,
} from './egg-catalog-options';
import { newerEggVersion } from './egg-system-tags';
import { TYRAVEX_EGGS_INDEX } from './egg-source';
import { validateEggManifest } from '../egg-manifest.validator';
import { decryptServiceEnvironment } from '@/modules/services/configuration/service-environment.crypto';
import { compatibleEggDefinition } from './egg-definition-compatibility';
import { eggDefinitionWorkspaceReservation } from './egg-definition-reservation';

/** Installed volumes only receive compatible definitions; their runtime recipe is preserved. */
@Injectable()
export class EggServiceUpdateService {
  constructor(private readonly prisma: PrismaService) {}

  async applyEnabled(actorId: number | null, id: string) {
    const egg = await this.prisma.egg.findUnique({
      where: { id },
      include: { repository: true },
    });
    if (
      !egg?.isEnabled ||
      egg.sourceType !== 'OFFICIAL' ||
      !egg.repository.isOfficial ||
      egg.repository.url !== TYRAVEX_EGGS_INDEX ||
      egg.repository.status !== 'ENABLED' ||
      egg.repository.archivedAt
    )
      return null;
    return this.apply(actorId, id);
  }

  async apply(actorId: number | null, targetId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const reference = await tx.egg.findUnique({
          where: { id: targetId },
          select: { repositoryId: true, key: true },
        });
        if (!reference) throw new NotFoundException('Egg not found');
        const candidates = await tx.service.findMany({
          where: {
            eggId: { not: targetId },
            egg: { repositoryId: reference.repositoryId, key: reference.key },
          },
          select: { id: true },
          orderBy: { id: 'asc' },
        });
        // Match configuration editing: service locks precede the repository lock.
        for (const candidate of candidates)
          await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${candidate.id} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "EggRepository" WHERE "id" = ${reference.repositoryId} FOR UPDATE`;
        const target = await tx.egg.findUnique({
          where: { id: targetId },
          include: { repository: true },
        });
        if (
          !target ||
          target.sourceType !== 'OFFICIAL' ||
          !target.repository.isOfficial ||
          target.repository.url !== TYRAVEX_EGGS_INDEX ||
          target.repository.status !== 'ENABLED' ||
          target.repository.archivedAt ||
          !target.isEnabled
        )
          throw new ConflictException(
            'Enable an Egg from the official repository first',
          );
        validateEggManifest(target.manifest);
        const manifest = target.manifest as unknown as EggManifest;
        const result: EggServiceUpdateResult = { updated: 0, skipped: [] };
        for (const candidate of candidates) {
          const service = await tx.service.findUnique({
            where: { id: candidate.id },
            include: { egg: true, eggConfiguration: true },
          });
          if (
            !service?.egg ||
            service.egg.repositoryId !== target.repositoryId ||
            service.egg.key !== target.key ||
            !newerEggVersion(target.version, service.egg.version)
          )
            continue;
          let reason:
            | EggServiceUpdateResult['skipped'][number]['reason']
            | undefined;
          const installed = service.installStatus === 'INSTALLED';
          if (service.installStatus !== 'DRAFT' && !installed)
            reason = 'INSTALLATION_REQUIRES_REVIEW';
          else if (
            (await tx.job.count({
              where: {
                serviceId: service.id,
                OR: [
                  {
                    status: {
                      in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'],
                    },
                  },
                  ...(!installed ? [{ agentCommands: { some: {} } }] : []),
                ],
              },
            })) ||
            (await tx.serviceScheduleRun.count({
              where: { serviceId: service.id, status: 'RUNNING' },
            })) ||
            (await tx.serviceWorkspaceOperation.count({
              where: eggDefinitionWorkspaceReservation(service.id, installed),
            }))
          )
            reason = 'SERVICE_OPERATION_ACTIVE';
          let image: string | undefined;
          if (!reason) {
            try {
              const previous = service.egg.manifest as unknown as EggManifest;
              if (
                previous.category !== manifest.category ||
                previous.catalog?.install.mode !==
                  manifest.catalog?.install.mode
              )
                throw new Error('Workload changed');
              const selection = {
                profileId: service.eggConfiguration?.profileId ?? undefined,
                runtimeVersion:
                  service.eggConfiguration?.runtimeVersion ?? undefined,
              };
              if (
                installed &&
                !compatibleEggDefinition(previous, manifest, selection)
              )
                throw new Error('Runtime change requires a software plan');
              image = resolveEggSelection(manifest, selection).image;
              const profileId =
                selection.profileId ?? manifest.catalog?.defaultProfile;
              const previousProfileId =
                selection.profileId ?? previous.catalog?.defaultProfile;
              if (
                JSON.stringify(
                  previous.catalog?.profiles.find(
                    (profile) => profile.id === previousProfileId,
                  )?.application,
                ) !==
                JSON.stringify(
                  manifest.catalog?.profiles.find(
                    (profile) => profile.id === profileId,
                  )?.application,
                )
              )
                throw new Error('Application source changed');
              const values = decryptServiceEnvironment(
                service.id,
                service.eggConfiguration?.environmentEncrypted,
              );
              if (
                resolveEggVariables(manifest, selection.profileId).some(
                  (variable) => variable.required && !values[variable.name],
                )
              )
                throw new Error('Required variable missing');
            } catch {
              reason = 'CONFIGURATION_REQUIRES_REVIEW';
            }
          }
          if (reason) {
            result.skipped.push({ serviceId: service.id, reason });
            continue;
          }
          await tx.service.update({
            where: { id: service.id },
            data: {
              eggId: target.id,
              ...(!installed ? { dockerImage: image } : {}),
            },
          });
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'SERVICE_EGG_UPDATED',
              targetType: 'SERVICE',
              targetId: service.id,
              metadata: {
                previousEggId: service.eggId,
                eggId: target.id,
                previousVersion: service.egg.version,
                version: target.version,
              },
            },
          });
          result.updated++;
        }
        return result;
      },
      { timeout: 30000 },
    );
  }
}
