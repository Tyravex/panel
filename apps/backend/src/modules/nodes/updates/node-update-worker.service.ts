import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '../nodes.service';
import { AgentWebSocketLifecycle } from '../transport/websocket/agent-websocket.lifecycle';
import { NodeUpdatesService } from './node-updates.service';
import { agentVersion } from './agent-releases';

const uuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v);
const phases = [
  'DOWNLOADING',
  'VERIFYING',
  'INSTALLING',
  'RESTARTING',
  'HEALTH_CHECK',
  'COMPLETED',
  'ROLLING_BACK',
  'ROLLED_BACK',
  'FAILED',
];
@Injectable()
export class NodeUpdateWorkerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nodes: NodesService,
    private readonly updates: NodeUpdatesService,
    private readonly transport: AgentWebSocketLifecycle,
  ) {}
  async authenticate(nodeId: string, token: string) {
    if (
      typeof token !== 'string' ||
      token.length > 256 ||
      !(await this.nodes.authenticateNode(nodeId, token))
    )
      throw new UnauthorizedException();
  }
  async poll(nodeId: string, body: Record<string, unknown>) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some(
        (k) => !['workerId', 'platform', 'version', 'protocol'].includes(k),
      )
    )
      throw new BadRequestException('AGENT_UPDATE_WORKER_INVALID');
    const { workerId, platform, version, protocol } = body;
    if (
      !uuid(workerId) ||
      !['windows/amd64', 'linux/amd64', 'linux/arm64'].includes(
        platform as string,
      ) ||
      typeof version !== 'string' ||
      version.length > 64 ||
      protocol !== 1
    )
      throw new BadRequestException('AGENT_UPDATE_WORKER_INVALID');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id"=${nodeId} FOR UPDATE`;
      const state = await tx.nodeAgentUpdateState.findUnique({
        where: { nodeId },
      });
      const active = await tx.nodeAgentUpdateOperation.findFirst({
        where: { nodeId, status: { in: ['PENDING', 'RUNNING', 'UNKNOWN'] } },
      });
      if (
        (active && active.workerId !== workerId) ||
        (state?.workerId &&
          state.workerId !== workerId &&
          state.workerSeenAt &&
          Date.now() - state.workerSeenAt.getTime() < 45000)
      )
        throw new ConflictException('AGENT_UPDATE_WORKER_CONFLICT');
      const data = {
        workerId,
        workerSeenAt: new Date(),
        platform: platform as string,
        ...(agentVersion(version) ? { currentVersion: version } : {}),
      };
      await tx.nodeAgentUpdateState.upsert({
        where: { nodeId },
        create: { nodeId, ...data },
        update: data,
      });
      // Heartbeats keep a long download alive without claiming its success.
      await tx.nodeAgentUpdateOperation.updateMany({
        where: { nodeId, workerId, status: 'RUNNING' },
        data: { updatedAt: new Date() },
      });
    });
    let task = await this.prisma.nodeAgentUpdateOperation.findFirst({
      where: {
        nodeId,
        workerId,
        status: { in: ['PENDING', 'RUNNING', 'UNKNOWN'] },
      },
    });
    if (task?.status === 'PENDING') {
      if (Date.now() - task.createdAt.getTime() > 600000) {
        await this.prisma.nodeAgentUpdateOperation.updateMany({
          where: { id: task.id, status: 'PENDING' },
          data: {
            status: 'CANCELLED',
            phase: 'FAILED',
            errorCode: 'PLAN_EXPIRED',
            finishedAt: new Date(),
          },
        });
        task = null;
      } else {
        const selected = task;
        try {
          task = await this.prisma.$transaction(async (tx) => {
            await this.updates.idle(tx, nodeId, selected.id);
            if (
              selected.previousVersion !== version ||
              selected.platform !== platform
            )
              throw new ConflictException('AGENT_UPDATE_VERSION_CHANGED');
            const claimed = await tx.nodeAgentUpdateOperation.updateMany({
              where: { id: selected.id, status: 'PENDING', workerId },
              data: { status: 'RUNNING', phase: 'DOWNLOADING', progress: 5 },
            });
            return claimed.count
              ? tx.nodeAgentUpdateOperation.findUnique({
                  where: { id: selected.id },
                })
              : null;
          });
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
          // Wait for safe quiescence. Expiry is bounded; no commands are cancelled.
          task = null;
        }
      }
    }
    return {
      task: task
        ? {
            id: task.id,
            version: task.version,
            previousVersion: task.previousVersion,
            status: task.status,
          }
        : null,
      connected: this.transport.isNodeConnected(nodeId),
      observedVersion: this.transport.getNodeAgentVersion(nodeId),
    };
  }
  async report(
    nodeId: string,
    operationId: string,
    body: Record<string, unknown>,
  ) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some(
        (k) => !['workerId', 'phase', 'progress', 'errorCode'].includes(k),
      )
    )
      throw new BadRequestException('AGENT_UPDATE_REPORT_INVALID');
    if (
      !uuid(operationId) ||
      !uuid(body.workerId) ||
      !phases.includes(body.phase as string) ||
      !Number.isInteger(body.progress) ||
      Number(body.progress) < 0 ||
      Number(body.progress) > 100
    )
      throw new BadRequestException('AGENT_UPDATE_REPORT_INVALID');
    const phase = body.phase as string;
    const row = await this.prisma.nodeAgentUpdateOperation.findFirst({
      where: { id: operationId, nodeId, workerId: body.workerId },
    });
    if (!row) throw new ConflictException('AGENT_UPDATE_OPERATION_MISMATCH');
    if (!['RUNNING', 'UNKNOWN'].includes(row.status))
      return { ok: true, terminal: true };
    if (
      phase === 'COMPLETED' &&
      (!this.transport.isNodeConnected(nodeId) ||
        this.transport.getNodeAgentVersion(nodeId) !== row.version)
    )
      throw new ConflictException('AGENT_UPDATE_HEALTH_PENDING');
    if (
      phase === 'ROLLED_BACK' &&
      (!this.transport.isNodeConnected(nodeId) ||
        this.transport.getNodeAgentVersion(nodeId) !== row.previousVersion)
    )
      throw new ConflictException('AGENT_UPDATE_HEALTH_PENDING');
    const unsafe =
      phase === 'FAILED' &&
      (body.errorCode === 'ROLLBACK_FAILED' ||
        !['DOWNLOADING', 'VERIFYING'].includes(row.phase));
    const terminal =
      ['COMPLETED', 'ROLLED_BACK', 'FAILED'].includes(phase) && !unsafe;
    const status = unsafe
      ? 'UNKNOWN'
      : phase === 'COMPLETED'
        ? 'SUCCEEDED'
        : terminal
          ? 'FAILED'
          : 'RUNNING';
    // Error codes are an allowlist; remote output and configuration never enter the journal.
    const errorCode =
      (terminal || unsafe) && phase !== 'COMPLETED'
        ? [
            'SIGNATURE_INVALID',
            'DOWNLOAD_FAILED',
            'HEALTH_FAILED',
            'RECOVERED_AFTER_RESTART',
            'PACKAGE_INVALID',
            'ROLLBACK_FAILED',
          ].includes(body.errorCode as string)
          ? (body.errorCode as string)
          : 'AGENT_UPDATE_FAILED'
        : null;
    await this.prisma.$transaction(async (tx) => {
      const actor = terminal
        ? await tx.user.findUnique({
            where: { id: row.actorId },
            select: { id: true },
          })
        : null;
      const events = Array.isArray(row.events) ? row.events : [];
      const changed = await tx.nodeAgentUpdateOperation.updateMany({
        where: {
          id: row.id,
          workerId: body.workerId as string,
          status: { in: ['RUNNING', 'UNKNOWN'] },
        },
        data: {
          phase,
          status,
          progress: phase === 'COMPLETED' ? 100 : Number(body.progress),
          errorCode,
          events: [
            ...events.slice(-39),
            {
              phase,
              at: new Date().toISOString(),
              progress: Number(body.progress),
            },
          ],
          ...(terminal ? { finishedAt: new Date() } : {}),
        },
      });
      if (terminal && changed.count)
        await tx.adminAuditLog.create({
          data: {
            actorId: actor?.id,
            action:
              phase === 'COMPLETED'
                ? 'NODE_AGENT_UPDATE_COMPLETED'
                : 'NODE_AGENT_UPDATE_FAILED',
            targetType: 'NODE',
            targetId: nodeId,
            metadata: {
              operationId: row.id,
              version: row.version,
              phase,
              errorCode,
            },
          },
        });
    });
    return { ok: true, terminal };
  }
}
