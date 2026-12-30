import { gameInstallProject } from '@/modules/services/games/game-install-project';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { setServiceDesiredState } from '@/modules/services/operations/restart-policy.store';
import { assertSoftwareIdle } from '@/modules/services/software/operations/software-reservation';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';
import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';

import type { EggManifest } from '@shared/types';
import { createServiceInstallSnapshotV2 } from './service-install-snapshot';
import { minecraftProxyProject } from '@/modules/services/minecraft/proxy/minecraft-proxy-project';
import { minecraftInstallProject } from '@/modules/services/minecraft/minecraft-install-project';
import { serviceNetworkSnapshot } from '@/modules/node-network/service-network-snapshot';
import type { ServiceProjectFilesService } from '@/modules/services/files/service-project-files.service';

import type { ServicePowerAction as ServiceLifecycleAction } from '@shared/types';
export type { ServicePowerAction as ServiceLifecycleAction } from '@shared/types';

/** Reserve lifecycle work in one transaction so conflicting jobs cannot both pass the idle checks. */
export function createServiceLifecycleJob(
  prisma: PrismaService,
  userId: number,
  serviceId: string,
  type: ServiceLifecycleAction,
  scope?: { ownerId: number },
  files?: ServiceProjectFilesService,
  canForceStop?: (nodeId: string) => boolean,
  runtimeFiles?: (nodeId: string) => boolean,
  scheduled?: {
    id: string;
    workerId: string;
    expectedPhase: string;
    nextPhase: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    // The row lock must cover the idle checks and job creation, not just the configuration read.
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
    const service = await tx.service.findUnique({
      where: { id: serviceId },
      include: { egg: true, eggConfiguration: true },
    });
    if (!service || (scope && scope.ownerId !== userId))
      throw new NotFoundException('Service not found');
    const required = `service:power:${type === 'KILL' ? 'stop' : type.toLowerCase()}`;
    const access = await resolveServiceAccess(
      tx,
      userId,
      serviceId,
      required,
      !scope,
    );
    if (!service.nodeId || service.installStatus !== 'INSTALLED')
      throw new ConflictException('Service must be installed on a node');
    await assertSoftwareIdle(tx, serviceId, {
      allowDatabaseStop: type === 'STOP' || type === 'KILL',
    });
    if (
      await tx.job.findFirst({
        where: {
          serviceId,
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
        select: { id: true },
      })
    )
      throw new ConflictException('A service operation is already active');
    await assertScheduleReservation(
      tx,
      serviceId,
      scheduled?.id,
      service.userId ?? undefined,
      service.nodeId,
    );
    if (
      scheduled &&
      !(await tx.serviceScheduleRun.findFirst({
        where: {
          id: scheduled.id,
          workerId: scheduled.workerId,
          phase: scheduled.expectedPhase,
          status: 'RUNNING',
        },
      }))
    )
      throw new ConflictException('SCHEDULE_PHASE_CHANGED');
    if (type === 'KILL' && !canForceStop?.(service.nodeId))
      throw new ConflictException('AGENT_KILL_UNAVAILABLE');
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
      throw new ConflictException('A workspace mutation is active');
    let installConfig: object = {
      nodeId: service.nodeId,
      ...(type === 'KILL' ? { force: true } : {}),
    };
    if (type !== 'STOP' && type !== 'KILL') {
      if (!service.egg) throw new ConflictException('EGG_REQUIRED');
      if (
        service.eggConfiguration?.sourceType === 'FILES' &&
        !runtimeFiles?.(service.nodeId)
      ) {
        if (!files)
          throw new ConflictException('Project file validation unavailable');
        const blockers = await files.blockers(service);
        if (blockers.length) throw new BadRequestException(blockers[0]);
      }
      installConfig = createServiceInstallSnapshotV2(
        service,
        {
          id: service.egg.id,
          key: service.egg.key,
          version: service.egg.version,
        },
        service.egg.manifest as unknown as EggManifest,
        ['steamcmd', 'hytale', 'native-archive'].includes(
          (service.egg.manifest as unknown as EggManifest).catalog?.install
            .mode ?? '',
        )
          ? await gameInstallProject(
              tx,
              service.id,
              service.nodeId,
              service.egg.manifest as unknown as EggManifest,
            )
          : (service.egg.manifest as unknown as EggManifest).catalog?.install
                .mode === 'minecraft'
            ? await minecraftInstallProject(tx, service.id, service.nodeId)
            : (service.egg.manifest as unknown as EggManifest).catalog?.install
                  .mode === 'minecraft-proxy'
              ? await minecraftProxyProject(tx, service.id, service.nodeId)
              : undefined,
        await serviceNetworkSnapshot(
          tx,
          service,
          service.egg.manifest as unknown as EggManifest,
        ),
      );
    }
    const job = await tx.job.create({
      data: {
        userId,
        serviceId,
        type: type === 'KILL' ? 'STOP' : type,
        status: 'PENDING',
        installConfig: {
          ...installConfig,
          _serviceAccess: {
            actorId: userId,
            ownerId: access.ownerId,
            required,
            administrative: !scope,
          },
        },
        progress: 0,
      },
    });
    await setServiceDesiredState(
      tx,
      serviceId,
      type === 'STOP' || type === 'KILL' ? 'STOPPED' : 'RUNNING',
    );
    if (scheduled)
      await tx.serviceScheduleRun.update({
        where: { id: scheduled.id },
        data: {
          phase: scheduled.nextPhase,
          jobId: job.id,
          expiresAt: new Date(Date.now() + 600000),
        },
      });
    return job;
  });
}
