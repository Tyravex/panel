import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, type NodeAgentUpdateOperation } from '@prisma/client';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import type {
  AgentUpdateOperation,
  AgentUpdatePlan,
  NodeAgentUpdates,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { AgentWebSocketLifecycle } from '../transport/websocket/agent-websocket.lifecycle';
import { AgentReleases, agentVersion, newerAgent } from './agent-releases';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';

const active = ['PENDING', 'RUNNING', 'UNKNOWN'];
export const isAgentUpdateWorkerOnline = (at?: Date | null) =>
  !!at && Date.now() - at.getTime() < 45000;
export function agentUpdateView(
  row: NodeAgentUpdateOperation,
): AgentUpdateOperation {
  return {
    id: row.id,
    nodeId: row.nodeId,
    version: row.version,
    previousVersion: row.previousVersion,
    status: row.status as AgentUpdateOperation['status'],
    phase: row.phase as AgentUpdateOperation['phase'],
    progress: row.progress,
    errorCode: row.errorCode,
    events: Array.isArray(row.events)
      ? (row.events as unknown as AgentUpdateOperation['events'])
      : [],
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}
@Injectable()
export class NodeUpdatesService implements OnModuleInit, OnModuleDestroy {
  readonly releases = new AgentReleases();
  // Preview tokens authorize one exact observed worker/version pair for ten minutes.
  private readonly plans = new Map<
    string,
    { plan: AgentUpdatePlan; workerId: string }
  >();
  private timer?: NodeJS.Timeout;
  private scan?: Promise<void>;
  private lastScan = 0;
  constructor(
    private readonly prisma: PrismaService,
    private readonly transport: AgentWebSocketLifecycle,
    private readonly notifications: NotificationsService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      if (Date.now() - this.lastScan >= 6 * 3600000) {
        this.lastScan = Date.now();
        this.scan ??= this.checkAll()
          .catch(() => undefined)
          .finally(() => {
            this.scan = undefined;
          });
      }
    }, 60000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.scan;
  }
  private async checkAll() {
    // One cached GitHub response is shared across nodes and channels.
    const nodes = await this.prisma.node.findMany({
      select: { id: true },
      take: 10000,
    });
    for (const node of nodes) await this.status(node.id);
  }
  async status(nodeId: string, force = false): Promise<NodeAgentUpdates> {
    const state = await this.prisma.nodeAgentUpdateState.upsert({
      where: { nodeId },
      create: { nodeId },
      update: {},
    });
    const currentVersion =
      this.transport.getNodeAgentVersion(nodeId) ?? state.currentVersion;
    if (currentVersion && currentVersion !== state.currentVersion)
      await this.prisma.nodeAgentUpdateState.update({
        where: { nodeId },
        data: { currentVersion },
      });
    await this.prisma.nodeAgentUpdateOperation.updateMany({
      where: {
        nodeId,
        status: 'RUNNING',
        updatedAt: { lt: new Date(Date.now() - 180000) },
      },
      data: { status: 'UNKNOWN', errorCode: 'WORKER_DISCONNECTED' },
    });
    const release =
      force || state.automaticChecks
        ? await this.releases.get(state.channel as 'stable' | 'testing', force)
        : this.releases.peek(state.channel as 'stable' | 'testing');
    const updateAvailable =
      !!release.latest &&
      !!currentVersion &&
      newerAgent(release.latest.version, currentVersion);
    if (
      updateAvailable &&
      state.notifyUpdates &&
      state.notifiedVersion !== release.latest!.version
    )
      await this.notify(nodeId, release.latest!.version);
    return {
      nodeId,
      currentVersion,
      connected: this.transport.isNodeConnected(nodeId),
      platform: state.platform,
      workerConnected: isAgentUpdateWorkerOnline(state.workerSeenAt),
      channel: state.channel as 'stable' | 'testing',
      automaticChecks: state.automaticChecks,
      notifyUpdates: state.notifyUpdates,
      ...release,
      updateAvailable,
      operations: (
        await this.prisma.nodeAgentUpdateOperation.findMany({
          where: { nodeId },
          take: 30,
          orderBy: { createdAt: 'desc' },
        })
      ).map(agentUpdateView),
    };
  }
  private async notify(nodeId: string, version: string) {
    const claimed = await this.prisma.nodeAgentUpdateState.updateMany({
      where: {
        nodeId,
        OR: [{ notifiedVersion: null }, { notifiedVersion: { not: version } }],
      },
      data: { notifiedVersion: version },
    });
    if (!claimed.count) return;
    try {
      const node = await this.prisma.node.findUniqueOrThrow({
        where: { id: nodeId },
        select: { name: true },
      });
      const users = await this.prisma.user.findMany({
        where: {
          isActive: true,
          roles: {
            some: { role: { permissions: { some: { name: 'node:manage' } } } },
          },
        },
        select: { id: true },
        take: 10000,
      });
      for (const user of users)
        await this.notifications.create(
          user.id,
          `tyravex:agent-update:v1:${JSON.stringify({ nodeId, version })}`,
          {
            audience: 'ADMIN',
            category: 'UPDATE',
            severity: 'info',
            resourceType: 'NODE',
            resourceId: nodeId,
            resourceName: node.name,
            eventKey: 'agentUpdateAvailable',
            dedupeKey: `agent-update:${nodeId}:${version}`,
            dedupeWindowMs: 86400000,
          },
        );
    } catch (error) {
      await this.prisma.nodeAgentUpdateState.updateMany({
        where: { nodeId, notifiedVersion: version },
        data: { notifiedVersion: null },
      });
      throw error;
    }
  }
  async configure(
    nodeId: string,
    body: Record<string, unknown>,
    actorId: number,
  ) {
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new BadRequestException('AGENT_UPDATE_INVALID_SETTINGS');
    if (
      !['stable', 'testing'].includes(body.channel as string) ||
      typeof body.automaticChecks !== 'boolean' ||
      typeof body.notifyUpdates !== 'boolean' ||
      Object.keys(body).some(
        (k) => !['channel', 'automaticChecks', 'notifyUpdates'].includes(k),
      )
    )
      throw new BadRequestException('AGENT_UPDATE_INVALID_SETTINGS');
    await this.prisma.$transaction(async (tx) => {
      await tx.nodeAgentUpdateState.upsert({
        where: { nodeId },
        create: {
          nodeId,
          channel: body.channel as string,
          automaticChecks: body.automaticChecks as boolean,
          notifyUpdates: body.notifyUpdates as boolean,
        },
        update: {
          channel: body.channel as string,
          automaticChecks: body.automaticChecks as boolean,
          notifyUpdates: body.notifyUpdates as boolean,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'NODE_AGENT_UPDATE_SETTINGS',
          targetType: 'NODE',
          targetId: nodeId,
          metadata: body as Prisma.InputJsonObject,
        },
      });
    });
    return this.status(nodeId);
  }
  private async readiness(nodeId: string) {
    const state = await this.prisma.nodeAgentUpdateState.findUnique({
      where: { nodeId },
    });
    if (
      !state?.workerId ||
      !isAgentUpdateWorkerOnline(state.workerSeenAt) ||
      !state.platform
    )
      throw new ConflictException('AGENT_UPDATE_WORKER_OFFLINE');
    const version = this.transport.getNodeAgentVersion(nodeId);
    if (!version || !agentVersion(version))
      throw new ConflictException('AGENT_UPDATE_VERSION_UNKNOWN');
    if (state.currentVersion !== version)
      throw new ConflictException('AGENT_UPDATE_VERSION_CHANGED');
    return { ...state, version };
  }
  async plan(nodeId: string): Promise<AgentUpdatePlan> {
    const state = await this.readiness(nodeId);
    const releases = await this.releases.get(
      state.channel as 'stable' | 'testing',
      true,
    );
    if (
      releases.error ||
      !releases.latest ||
      !newerAgent(releases.latest.version, state.version)
    )
      throw new ConflictException('AGENT_UPDATE_NOT_AVAILABLE');
    if (!releases.latest.signedPackage)
      throw new ConflictException('AGENT_UPDATE_PACKAGE_MISSING');
    await this.prisma.$transaction(async (tx) => {
      await this.idle(tx, nodeId);
    });
    for (const [key, value] of this.plans)
      if (Date.parse(value.plan.expiresAt) < Date.now()) this.plans.delete(key);
    if (this.plans.size >= 1000)
      throw new ConflictException('AGENT_UPDATE_BUSY');
    const token = randomBytes(32).toString('hex');
    const plan: AgentUpdatePlan = {
      nodeId,
      version: releases.latest.version,
      previousVersion: state.version,
      platform: state.platform!,
      releaseUrl: releases.latest.url,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      token,
    };
    this.plans.set(createHash('sha256').update(token).digest('hex'), {
      plan,
      workerId: state.workerId!,
    });
    return plan;
  }
  async install(nodeId: string, token: unknown, actorId: number) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
      throw new BadRequestException('AGENT_UPDATE_PLAN_EXPIRED');
    const key = createHash('sha256').update(token).digest('hex');
    const entry = this.plans.get(key);
    if (
      !entry ||
      entry.plan.nodeId !== nodeId ||
      Date.parse(entry.plan.expiresAt) < Date.now()
    )
      throw new BadRequestException('AGENT_UPDATE_PLAN_EXPIRED');
    const state = await this.readiness(nodeId);
    if (
      state.workerId !== entry.workerId ||
      state.version !== entry.plan.previousVersion ||
      state.platform !== entry.plan.platform ||
      (state.channel === 'stable' && entry.plan.version.includes('-'))
    )
      throw new ConflictException('AGENT_UPDATE_VERSION_CHANGED');
    const row = await this.prisma.$transaction(async (tx) => {
      await this.idle(tx, nodeId);
      const op = await tx.nodeAgentUpdateOperation.create({
        data: {
          id: randomUUID(),
          nodeId,
          version: entry.plan.version,
          previousVersion: state.version,
          platform: entry.plan.platform,
          actorId,
          workerId: entry.workerId,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'NODE_AGENT_UPDATE_REQUESTED',
          targetType: 'NODE',
          targetId: nodeId,
          metadata: { operationId: op.id, version: op.version },
        },
      });
      return op;
    });
    this.plans.delete(key);
    return agentUpdateView(row);
  }
  /** Shared Node lock prevents new dispatches from entering between idle check and claim. */
  async idle(tx: Prisma.TransactionClient, nodeId: string, exceptId?: string) {
    await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id"=${nodeId} FOR UPDATE`;
    if (
      await tx.nodeAgentUpdateOperation.count({
        where: {
          nodeId,
          status: { in: active },
          ...(exceptId ? { id: { not: exceptId } } : {}),
        },
      })
    )
      throw new ConflictException('AGENT_UPDATE_BUSY');
    const [jobs, commands, workspace, transfers, sftp] = await Promise.all([
      tx.job.count({
        where: {
          service: { nodeId },
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
      }),
      tx.agentCommand.count({
        where: {
          nodeId,
          status: { in: ['PREPARED', 'SENT', 'ACCEPTED', 'UNKNOWN'] },
        },
      }),
      tx.serviceWorkspaceOperation.count({
        where: {
          nodeId,
          operation: { notIn: [...WORKSPACE_READS] },
          status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
        },
      }),
      tx.serviceTransfer.count({
        where: {
          OR: [{ sourceNodeId: nodeId }, { targetNodeId: nodeId }],
          status: { in: ['QUEUED', 'RUNNING', 'UNKNOWN'] },
        },
      }),
      // Count all live leases, including revoked credentials whose helper may still be closing.
      tx.serviceSftpCredential.count({
        where: { service: { nodeId }, leaseUntil: { gt: new Date() } },
      }),
    ]);
    if (jobs + commands + workspace + transfers + sftp)
      throw new ConflictException('AGENT_UPDATE_OPERATIONS_ACTIVE');
  }
}
