import {
  nativeArchiveRecipe,
  steamGameRecipe,
  steamGameInstallationCapability,
} from '@shared/types';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentCommandsService } from '@/modules/nodes/transport/commands/agent-commands.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { mapServiceInstallPayload } from './service-install-payload.mapper';
import type { AgentCommandPayload } from '@/modules/nodes/protocol/agent-protocol';
import { MaintenancePolicy } from '@/modules/system-settings/maintenance/maintenance.policy';
import {
  serviceCommandDiagnostic,
  type ServiceCommandContext,
} from './service-command-diagnostics';

/** Dispatch durable jobs to connected agents, then project acknowledged outcomes back into panel state. */
@Injectable()
export class ServiceCommandWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopped = false;
  private readonly logger = new Logger(ServiceCommandWorker.name);
  private context: ServiceCommandContext = { stage: 'load-outcomes' };
  constructor(
    private readonly prisma: PrismaService,
    private readonly commands: AgentCommandsService,
    private readonly transport: AgentWebSocketLifecycle,
    @Optional() private readonly maintenance?: MaintenancePolicy,
  ) {}
  onModuleInit() {
    if (process.env.SERVICE_AGENT_COMMANDS_ENABLED !== 'true') return;
    this.timer = setInterval(() => void this.tick(), 1000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }
  async tick() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    this.context = { stage: 'load-outcomes' };
    try {
      // Settle previous commands before looking for work that may depend on their completion.
      await this.projectOutcomes();
      this.context = { stage: 'load-jobs' };
      await this.dispatch();
    } catch (error) {
      this.logger.warn(
        serviceCommandDiagnostic(
          'service_command_coordination_failed',
          this.context,
          error,
        ),
      );
    } finally {
      this.busy = false;
    }
  }
  private async dispatch() {
    const connected = this.transport.getConnectedNodeIds();
    if (!connected.length) return;
    const jobs = await this.prisma.job.findMany({
      where: {
        serviceId: { not: null },
        service: { nodeId: { in: connected } },
        status: { in: ['PENDING', 'QUEUED'] },
        OR: [
          { agentCommands: { none: {} } },
          { agentCommands: { some: { status: 'PREPARED' } } },
        ],
      },
      include: { service: { select: { nodeId: true } } },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });
    // Avoid flooding one node: also check persisted in-flight commands from earlier ticks.
    const dispatchedNodes = new Set<string>();
    for (const job of jobs) {
      this.context = {
        stage: 'check-node',
        jobId: job.id,
        serviceId: job.serviceId,
        nodeId: job.service?.nodeId ?? undefined,
      };
      if (
        job.type === 'INSTALL' &&
        (await this.maintenance?.paused('installations'))
      )
        continue;
      if (this.stopped) return;
      const nodeId = job.service?.nodeId;
      if (!job.serviceId || !nodeId || !this.transport.isNodeConnected(nodeId))
        continue;
      if (
        dispatchedNodes.has(nodeId) ||
        (await this.prisma.agentCommand.findFirst({
          where: { nodeId, status: { in: ['SENT', 'ACCEPTED'] } },
          select: { id: true },
        }))
      )
        continue;
      const capabilities = this.transport.getNodeCapabilities(nodeId);
      const required =
        job.type === 'INSTALL'
          ? [
              'service.install.v2',
              'service.environment.secure.v1',
              'service.disk-monitor.v1',
              'service.environment-only.v1',
            ]
          : job.type === 'STOP'
            ? ['service.lifecycle.v1']
            : ['service.lifecycle.v1', 'service.environment-only.v1'];
      const forcedStop =
        job.type === 'STOP' &&
        (job.installConfig as { force?: unknown } | null)?.force === true;
      if (
        (job.installConfig as { project?: { kind?: string } } | null)?.project
          ?.kind === 'minecraft-proxy'
      )
        required.push('service.minecraft.proxy.v1');
      if (forcedStop) required.push('service.kill.v1');
      if (
        (job.installConfig as { project?: { kind?: string } } | null)?.project
          ?.kind === 'minecraft'
      )
        required.push('service.minecraft.v1');
      if (
        (
          job.installConfig as {
            project?: { softwareArtifact?: unknown };
          } | null
        )?.project?.softwareArtifact
      )
        required.push('service.minecraft.engines.v1');
      if (
        (job.installConfig as { project?: { kind?: string } } | null)?.project
          ?.kind === 'steam'
      ) {
        const snapshot = job.installConfig as {
          egg?: { key?: string };
          project?: { appId?: number };
          catalog?: { profileId?: string | null };
        } | null;
        const recipe = steamGameRecipe(snapshot?.egg?.key);
        required.push(
          recipe
            ? steamGameInstallationCapability(
                recipe,
                job.type === 'STOP' ? null : snapshot?.catalog?.profileId,
              )
            : snapshot?.project?.appId === 294420
              ? 'service.steamcmd.sevendaystodie.v1'
              : 'service.steamcmd.valheim.v1',
        );
      }
      const nativeKey = (job.installConfig as { egg?: { key?: string } } | null)
        ?.egg?.key;
      const nativeRecipe = nativeArchiveRecipe(nativeKey);
      if (nativeRecipe)
        required.push(`service.native-archive.${nativeRecipe.id}.v1`);
      if (!required.every((entry) => capabilities.includes(entry))) continue;
      try {
        this.context.stage = 'prepare-command';
        let payload: AgentCommandPayload;
        if (job.type === 'INSTALL') {
          const parameters = mapServiceInstallPayload(job, nodeId);
          if (
            parameters.formatVersion === 2 &&
            parameters.project.kind === 'files' &&
            !capabilities.includes('service.project-files.v1')
          )
            continue;
          if (
            parameters.formatVersion === 2 &&
            parameters.catalog.install.packageManager === 'pnpm' &&
            !capabilities.includes('service.package-manager.pnpm.v1')
          )
            continue;
          if (parameters.formatVersion !== 2)
            throw new Error('INSTALL_CONTRACT_V2_REQUIRED');
          if (
            (((parameters.project.kind === 'minecraft' ||
              parameters.project.kind === 'steam') &&
              parameters.project.hostIp) ||
              parameters.network?.some((binding) => binding.hostIp)) &&
            !capabilities.includes('service.network.addresses.v1')
          )
            continue;
          if (
            parameters.network?.length &&
            !capabilities.includes('service.network.v1')
          )
            continue;
          await this.prisma.job.updateMany({
            where: { id: job.id, status: 'PENDING' },
            data: { status: 'QUEUED', dispatchClaimedAt: new Date() },
          });
          const command = await this.commands.prepareInstall({
            jobId: job.id,
            serviceId: job.serviceId,
            nodeId,
          });
          this.context.commandId = command.id;
          payload = {
            commandId: command.id,
            serviceId: job.serviceId,
            operation: 'service.install',
            parameters: parameters as unknown as Record<string, unknown>,
          };
        } else {
          const operations: Record<string, string> = {
            START: 'service.start',
            STOP: 'service.stop',
            RESTART: 'service.restart',
          };
          const operation = operations[job.type];
          if (!operation) throw new Error('Unsupported service operation');
          const startParameters =
            job.type === 'STOP'
              ? forcedStop
                ? { force: true }
                : {}
              : mapServiceInstallPayload({ ...job, type: 'INSTALL' }, nodeId);
          const snapshot = job.installConfig as { nodeId?: string } | null;
          if (
            job.type !== 'STOP' &&
            'formatVersion' in startParameters &&
            startParameters.formatVersion === 2
          ) {
            const parameters = startParameters;
            if (
              (((parameters.project.kind === 'minecraft' ||
                parameters.project.kind === 'steam') &&
                parameters.project.hostIp) ||
                parameters.network?.some((binding) => binding.hostIp)) &&
              !capabilities.includes('service.network.addresses.v1')
            )
              continue;
          }
          if (
            job.type !== 'STOP' &&
            'network' in startParameters &&
            Array.isArray(startParameters.network) &&
            startParameters.network.length &&
            !capabilities.includes('service.network.v1')
          )
            continue;
          if (snapshot?.nodeId !== nodeId)
            throw new Error('Service node changed');
          await this.prisma.job.updateMany({
            where: { id: job.id, status: 'PENDING' },
            data: { status: 'QUEUED', dispatchClaimedAt: new Date() },
          });
          const command = await this.prisma.agentCommand.upsert({
            where: { jobCommandKey: `service:${job.id}` },
            update: {},
            create: {
              jobId: job.id,
              serviceId: job.serviceId,
              nodeId,
              operation,
              jobCommandKey: `service:${job.id}`,
            },
          });
          this.context.commandId = command.id;
          if (
            command.nodeId !== nodeId ||
            command.serviceId !== job.serviceId ||
            command.operation !== operation
          )
            throw new Error('Command target changed');
          payload = {
            commandId: command.id,
            serviceId: job.serviceId,
            operation,
            parameters: startParameters as unknown as Record<string, unknown>,
          };
        }
        if (job.type === 'INSTALL')
          await this.prisma.service.updateMany({
            where: {
              id: job.serviceId,
              installStatus: { in: ['DRAFT', 'FAILED'] },
              jobs: { some: { id: job.id, status: 'QUEUED' } },
            },
            data: { installStatus: 'INSTALLING' },
          });
        if (this.stopped) return;
        this.context.stage = 'send-command';
        if (await this.transport.sendDurableCommand(nodeId, payload))
          dispatchedNodes.add(nodeId);
      } catch (error) {
        this.logger.warn(
          serviceCommandDiagnostic(
            'service_command_dispatch_failed',
            this.context,
            error,
          ),
        );
        this.context.stage = 'dispatch-recovery';
        // Only fail before any transport claim. SENT/ACCEPTED/UNKNOWN may already have effects.
        const sent = await this.prisma.agentCommand.findFirst({
          where: {
            jobId: job.id,
            status: {
              in: ['SENT', 'ACCEPTED', 'UNKNOWN', 'COMPLETED', 'FAILED'],
            },
          },
          select: { id: true },
        });
        if (!sent) {
          await this.prisma.job.updateMany({
            where: { id: job.id, status: { in: ['PENDING', 'QUEUED'] } },
            data: {
              status: 'FAILED',
              errorMessage: 'SERVICE_DISPATCH_FAILED',
              finishedAt: new Date(),
            },
          });
          if (job.type === 'INSTALL')
            await this.prisma.service.updateMany({
              where: {
                id: job.serviceId,
                installStatus: 'INSTALLING',
                jobs: {
                  some: { id: job.id, status: 'FAILED' },
                  none: {
                    id: { not: job.id },
                    status: {
                      in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'],
                    },
                  },
                },
              },
              data: { installStatus: 'FAILED' },
            });
        }
      }
    }
  }
  private async projectOutcomes() {
    const commands = await this.prisma.agentCommand.findMany({
      where: {
        job: {
          serviceId: { not: null },
          status: { in: ['QUEUED', 'RUNNING'] },
        },
        status: { in: ['ACCEPTED', 'COMPLETED', 'FAILED', 'UNKNOWN'] },
      },
      take: 100,
    });
    for (const command of commands) {
      this.context = {
        stage: 'project-outcome',
        commandId: command.id,
        jobId: command.jobId,
        serviceId: command.serviceId,
        nodeId: command.nodeId,
      };
      await this.prisma.$transaction(async (tx) => {
        if (command.operation === 'service.install')
          await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${command.serviceId} FOR UPDATE`;
        // A missing acknowledgement does not prove failure; keep the job reserved for reconciliation.
        if (command.status === 'UNKNOWN') {
          await tx.job.updateMany({
            where: {
              id: command.jobId,
              status: { in: ['QUEUED', 'RUNNING'] },
              errorMessage: null,
            },
            data: { errorMessage: 'AGENT_OUTCOME_UNKNOWN' },
          });
          return;
        }
        if (command.status === 'ACCEPTED') {
          await tx.job.updateMany({
            where: { id: command.jobId, status: 'QUEUED' },
            data: { status: 'RUNNING', startedAt: new Date(), progress: 10 },
          });
          return;
        }
        const success = command.status === 'COMPLETED';
        const changed = await tx.job.updateMany({
          where: { id: command.jobId, status: { in: ['QUEUED', 'RUNNING'] } },
          data: {
            status: success ? 'COMPLETED' : 'FAILED',
            finishedAt: command.finishedAt ?? new Date(),
            progress: success ? 100 : 0,
            errorMessage: success
              ? null
              : (command.errorCode ?? 'AGENT_EXECUTION_FAILED'),
          },
        });
        if (changed.count && command.operation === 'service.install')
          await tx.service.updateMany({
            where: {
              id: command.serviceId,
              nodeId: command.nodeId,
              installStatus: 'INSTALLING',
            },
            data: { installStatus: success ? 'INSTALLED' : 'FAILED' },
          });
      });
    }
  }
}
