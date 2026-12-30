import { gameInstallProject } from '@/modules/services/games/game-install-project';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceProjectFilesService } from '@/modules/services/files/service-project-files.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { JobType, Prisma } from '@prisma/client';

import { PrismaService } from '@/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { validateEggManifest } from '../eggs/egg-manifest.validator';
import { createServiceInstallSnapshotV2 } from './service-install-snapshot';
import { minecraftProxyProject } from '@/modules/services/minecraft/proxy/minecraft-proxy-project';
import { minecraftInstallProject } from '@/modules/services/minecraft/minecraft-install-project';
import { serviceInstallFailureCode, type EggManifest } from '@shared/types';
import { canCancelUnsentInstallation } from './service-install-cancellation.service';
import {
  createServiceLifecycleJob,
  type ServiceLifecycleAction,
} from './service-lifecycle-job';
import { MaintenancePolicy } from '@/modules/system-settings/maintenance/maintenance.policy';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { installationEmailMissing } from '@/modules/services/configuration/installation-email-policy';
import { serviceNetworkSnapshot } from '@/modules/node-network/service-network-snapshot';

interface InstallManifest {
  category: string;
  runtime: {
    image: string;
    startup: string;
  };
  resources: {
    memoryMb: number;
    cpuPercent: number;
    diskMb: number;
  };
  variables?: Array<{
    name: string;
    required: boolean;
    secret: boolean;
  }>;
}

@Injectable()
export class ServiceJobsService {
  createScheduledLifecycle(
    userId: number,
    serviceId: string,
    action: ServiceLifecycleAction,
    scheduled: {
      id: string;
      workerId: string;
      expectedPhase: string;
      nextPhase: string;
    },
  ) {
    return createServiceLifecycleJob(
      this.prisma,
      userId,
      serviceId,
      action,
      { ownerId: userId },
      this.projectFiles,
      (nodeId) => this.supportsForceStop(nodeId),
      (nodeId) =>
        !!this.agent
          ?.getNodeCapabilities(nodeId)
          .includes('service.workspace.v1'),
      scheduled,
    );
  }
  createOwnerLifecycle(
    userId: number,
    serviceId: string,
    action: ServiceLifecycleAction,
  ) {
    return createServiceLifecycleJob(
      this.prisma,
      userId,
      serviceId,
      action,
      { ownerId: userId },
      this.projectFiles,
      (nodeId) => this.supportsForceStop(nodeId),
      (nodeId) =>
        !!this.agent
          ?.getNodeCapabilities(nodeId)
          .includes('service.workspace.v1'),
    );
  }
  createLifecycle(
    userId: number,
    serviceId: string,
    action: ServiceLifecycleAction,
  ) {
    return createServiceLifecycleJob(
      this.prisma,
      userId,
      serviceId,
      action,
      undefined,
      this.projectFiles,
      (nodeId) => this.supportsForceStop(nodeId),
      (nodeId) =>
        !!this.agent
          ?.getNodeCapabilities(nodeId)
          .includes('service.workspace.v1'),
    );
  }
  private supportsForceStop(nodeId: string) {
    return (
      !!this.agent?.isNodeConnected(nodeId) &&
      this.agent.getNodeCapabilities(nodeId).includes('service.kill.v1')
    );
  }
  private readonly logger = new Logger(ServiceJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly projectFiles?: ServiceProjectFilesService,
    private readonly agent?: AgentWebSocketLifecycle,
    @Optional() private readonly maintenance?: MaintenancePolicy,
    @Optional() private readonly configuration?: ConfigurationRepository,
  ) {}

  private async notifyInstallQueued(
    userId: number,
    serviceId: string,
  ): Promise<void> {
    try {
      const notification = await this.notificationsService.create(
        userId,
        `Installation requested for service ${serviceId}. Waiting for execution.`,
      );

      try {
        await this.notificationsGateway.sendToUser(userId, notification);
      } catch (error) {
        this.logger.warn(
          `Failed to deliver installation notification for service ${serviceId}: ${String(error)}`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Failed to save installation notification for service ${serviceId}: ${String(error)}`,
      );
    }
  }

  async getHistory(serviceId: string) {
    if (
      !(await this.prisma.service.findUnique({
        where: { id: serviceId },
        select: { id: true },
      }))
    )
      throw new NotFoundException('Service not found');
    const rows = await this.prisma.job.findMany({
      where: { serviceId },
      take: 20,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        status: true,
        progress: true,
        createdAt: true,
        errorMessage: true,
      },
    });
    return rows.map(({ errorMessage, ...row }) => ({
      ...row,
      errorCode: serviceInstallFailureCode(errorMessage),
    }));
  }

  async getOwnerHistory(userId: number, serviceId: string) {
    await resolveServiceAccess(this.prisma, userId, serviceId, 'service:view');
    if (
      !(await this.prisma.service.findFirst({
        where: { id: serviceId },
        select: { id: true },
      }))
    )
      throw new NotFoundException('Service not found');
    const history = await this.getHistory(serviceId);
    const access = await resolveServiceAccess(
      this.prisma,
      userId,
      serviceId,
      'service:view',
    );
    return access.permissions.includes('service:software:view')
      ? history
      : history.map((row) => ({
          id: row.id,
          type: row.type,
          status: row.status,
          progress: row.progress,
          createdAt: row.createdAt,
        }));
  }

  async getActive(userId: number, serviceId: string, administrative = false) {
    const initialAccess = await resolveServiceAccess(
      this.prisma,
      userId,
      serviceId,
      'service:view',
      administrative,
    );
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
      },
      select: {
        id: true,
      },
    });

    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const commandDetails = initialAccess.permissions.some((key) =>
      [
        'service:software:manage',
        'service:power:start',
        'service:power:stop',
        'service:power:restart',
        'service:operations:view',
      ].includes(key),
    );
    const job = await this.prisma.job.findFirst({
      where: {
        serviceId,
        status: {
          in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'],
        },
      },
      select: {
        id: true,
        type: true,
        queueJobId: commandDetails,
        agentCommands: commandDetails
          ? {
              select: {
                status: true,
                sentAt: true,
                acceptedAt: true,
                sessionId: true,
              },
            }
          : false,
        status: true,
        progress: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    const currentAccess = await resolveServiceAccess(
      this.prisma,
      userId,
      serviceId,
      'service:view',
      administrative,
    );
    if (!job) return null;
    const { agentCommands, ...visible } = job;
    delete (visible as Partial<typeof visible>).queueJobId;
    const canReadCommands =
      commandDetails &&
      currentAccess.permissions.some((key) =>
        [
          'service:software:manage',
          'service:power:start',
          'service:power:stop',
          'service:power:restart',
          'service:operations:view',
        ].includes(key),
      );
    const outcomeUnknown =
      canReadCommands &&
      agentCommands.some((command) => command.status === 'UNKNOWN');
    return {
      ...visible,
      ...(canReadCommands ? { outcomeUnknown } : {}),
      canReconcile:
        outcomeUnknown &&
        ['START', 'STOP', 'RESTART'].includes(job.type) &&
        currentAccess.permissions.includes(
          `service:power:${job.type.toLowerCase()}` as never,
        ),
      canCancel:
        canReadCommands &&
        currentAccess.permissions.includes('service:software:manage') &&
        canCancelUnsentInstallation(job),
    };
  }

  async create(
    userId: number,
    serviceId: string,
    type: JobType,
    administrative = false,
  ) {
    await this.maintenance?.assertAllowed('installations');
    const requireEmail = this.configuration
      ? (await this.configuration.read('security')).value
          .requireVerifiedEmailForInstall
      : false;
    if (type !== JobType.INSTALL) {
      throw new BadRequestException(
        'Only INSTALL is currently supported for services',
      );
    }

    const job = await this.prisma.$transaction(async (tx) => {
      // Serialize installation requests for the same service.
      const lockedServices = await tx.$queryRaw<Array<{ id: string }>>`
                SELECT "id"
                FROM "Service"
                WHERE "id" = ${serviceId}
                FOR UPDATE
            `;

      if (lockedServices.length === 0) {
        throw new NotFoundException('Service not found');
      }

      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: {
          id: true,
          nodeId: true,
          userId: true,
          eggId: true,
          dockerImage: true,
          memoryMb: true,
          cpuPercent: true,
          diskMb: true,
          installStatus: true,
          eggConfiguration: true,
          category: {
            select: {
              key: true,
            },
          },
        },
      });

      if (!service) {
        throw new NotFoundException('Service not found');
      }
      await resolveServiceAccess(
        tx,
        userId,
        serviceId,
        'service:software:manage',
        administrative,
      );

      if (requireEmail) {
        if (service.userId)
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${service.userId} FOR SHARE`;
        if (await installationEmailMissing(tx, service))
          throw new BadRequestException('EMAIL_VERIFICATION_REQUIRED');
      }

      if (
        service.installStatus !== 'DRAFT' &&
        service.installStatus !== 'FAILED'
      ) {
        throw new ConflictException('Service is not ready for installation');
      }

      if (!service.eggId) {
        throw new BadRequestException('Service has no assigned egg');
      }

      const eggReference = await tx.egg.findUnique({
        where: { id: service.eggId },
        select: {
          repositoryId: true,
        },
      });

      if (!eggReference) {
        throw new NotFoundException('Egg not found');
      }

      // Maintain lock order: Service -> EggRepository.
      const lockedRepositories = await tx.$queryRaw<Array<{ id: string }>>`
                SELECT "id"
                FROM "EggRepository"
                WHERE "id" = ${eggReference.repositoryId}
                FOR UPDATE
            `;

      if (lockedRepositories.length === 0) {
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
            select: {
              status: true,
            },
          },
        },
      });

      if (!egg) {
        throw new NotFoundException('Egg not found');
      }

      if (!egg.isEnabled || egg.repository.status !== 'ENABLED') {
        throw new ConflictException('Egg or its repository is disabled');
      }

      // Revalidate the stored manifest before capturing it.
      const validated = validateEggManifest(egg.manifest);
      const manifest = validated.manifest as unknown as InstallManifest;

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

      if (!service.nodeId) {
        throw new BadRequestException('Service has no assigned node');
      }

      if (
        !service.dockerImage?.trim() ||
        (!(egg.manifest as Record<string, unknown>).catalog &&
          service.dockerImage !== manifest.runtime.image.trim())
      ) {
        throw new BadRequestException(
          'Service Docker image does not match its egg',
        );
      }

      if (
        service.memoryMb === null ||
        !Number.isSafeInteger(service.memoryMb) ||
        service.memoryMb <= 0 ||
        service.cpuPercent === null ||
        !Number.isSafeInteger(service.cpuPercent) ||
        service.cpuPercent <= 0 ||
        service.diskMb === null ||
        !Number.isSafeInteger(service.diskMb) ||
        service.diskMb <= 0
      ) {
        throw new BadRequestException('Service has invalid resource limits');
      }

      const existingJob = await tx.job.findFirst({
        where: {
          serviceId,
          type: JobType.INSTALL,
          status: {
            in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'],
          },
        },
        select: {
          id: true,
        },
      });

      if (existingJob) {
        throw new ConflictException('An installation job already exists');
      }

      // Capture only non-secret installation data.
      // Variable values are deliberately excluded.
      const legacyConfig: Prisma.InputJsonObject = {
        formatVersion: 1,
        egg: {
          id: egg.id,
          key: egg.key,
          version: egg.version,
        },
        nodeId: service.nodeId,
        runtime: {
          image: manifest.runtime.image.trim(),
          startup: manifest.runtime.startup,
        },
        resources: {
          memoryMb: service.memoryMb,
          cpuPercent: service.cpuPercent,
          diskMb: service.diskMb,
        },
        variables: (manifest.variables ?? []).map((variable) => ({
          name: variable.name,
          required: variable.required,
          secret: variable.secret,
        })),
      };
      const installConfig = (egg.manifest as Record<string, unknown>).catalog
        ? (createServiceInstallSnapshotV2(
            service,
            { id: egg.id, key: egg.key, version: egg.version },
            egg.manifest as unknown as EggManifest,
            ['steamcmd', 'hytale', 'native-archive'].includes(
              (egg.manifest as unknown as EggManifest).catalog?.install.mode ??
                '',
            )
              ? await gameInstallProject(
                  tx,
                  service.id,
                  service.nodeId,
                  egg.manifest as unknown as EggManifest,
                )
              : (egg.manifest as unknown as EggManifest).catalog?.install
                    .mode === 'minecraft'
                ? await minecraftInstallProject(tx, service.id, service.nodeId)
                : (egg.manifest as unknown as EggManifest).catalog?.install
                      .mode === 'minecraft-proxy'
                  ? await minecraftProxyProject(tx, service.id, service.nodeId)
                  : undefined,
            await serviceNetworkSnapshot(
              tx,
              service,
              egg.manifest as unknown as EggManifest,
            ),
          ) as unknown as Prisma.InputJsonObject)
        : legacyConfig;

      // Database record only. No Agent or Docker execution.
      return tx.job.create({
        data: {
          userId,
          serviceId,
          type: JobType.INSTALL,
          status: 'PENDING',
          progress: 0,
          installConfig: {
            ...installConfig,
            _serviceAccess: {
              actorId: userId,
              ownerId: service.userId,
              required: 'service:software:manage',
              administrative,
            },
          },
        },
      });
    });

    // Notify only after the transaction has committed.
    // Notification failures must not invalidate the created job.
    await this.notifyInstallQueued(userId, serviceId);

    return job;
  }
}
