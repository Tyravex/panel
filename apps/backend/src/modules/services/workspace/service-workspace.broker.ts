import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import {
  finishSupportOperation,
  lockSupportAuditPlugin,
} from '@/modules/support-center/access/support-operation-audit';
import {
  authorizeSupportWorkspace,
  lockSupportPlugin,
  type SupportWorkspaceAccess,
  type StoredSupportWorkspaceAccess,
} from '@/modules/support-center/access/support-access.policy';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { WorkspaceTimingObserver } from './workspace-timing';
import { decodeWorkspaceArguments } from './workspace-arguments';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import {
  isWorkspaceRead,
  validateWorkspaceRequest,
  WORKSPACE_READS,
} from './workspace-contract';

@Injectable()
export class ServiceWorkspaceBroker implements OnModuleInit, OnModuleDestroy {
  private runtimeCache = new Map<
    string,
    { expires: number; promise: Promise<Record<string, unknown>> }
  >();
  private waiting = new Map<
    string,
    {
      resolve: (value: Record<string, unknown>) => void;
      reject: (reason: unknown) => void;
      timer: NodeJS.Timeout;
    }
  >();
  constructor(
    private readonly prisma: PrismaService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  async onModuleInit() {
    // A restart must never replay a filesystem mutation with an uncertain outcome.
    await this.prisma.serviceWorkspaceOperation.updateMany({
      where: { status: { in: ['PREPARED', 'SENT', 'EXECUTING'] } },
      data: { status: 'UNKNOWN', finishedAt: new Date() },
    });
  }
  onModuleDestroy() {
    for (const entry of this.waiting.values()) {
      clearTimeout(entry.timer);
      entry.reject(
        new ServiceUnavailableException('WORKSPACE_OUTCOME_UNKNOWN'),
      );
    }
    this.waiting.clear();
    this.runtimeCache.clear();
  }
  async status(actorId: number, serviceId: string, administrative = false) {
    return this.readRuntime(
      actorId,
      serviceId,
      'runtime.status',
      administrative,
    );
  }
  async metrics(
    actorId: number,
    serviceId: string,
    timing?: WorkspaceTimingObserver,
  ) {
    return this.readRuntime(
      actorId,
      serviceId,
      'runtime.metrics',
      false,
      timing,
    );
  }
  async preflight(actorId: number, serviceId: string) {
    return this.readRuntime(actorId, serviceId, 'runtime.preflight');
  }
  async network(actorId: number, serviceId: string) {
    return this.readRuntime(actorId, serviceId, 'runtime.network');
  }
  async readRuntime(
    actorId: number,
    serviceId: string,
    requested:
      | 'runtime.status'
      | 'runtime.metrics'
      | 'runtime.logs'
      | 'runtime.preflight'
      | 'runtime.network',
    administrative = false,
    timing?: WorkspaceTimingObserver,
  ): Promise<Record<string, unknown>> {
    const started = performance.now();
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, ...(!administrative ? { userId: actorId } : {}) },
      select: {
        nodeId: true,
        installStatus: true,
        updatedAt: true,
        eggConfiguration: { select: { updatedAt: true } },
      },
    });
    timing?.('database', performance.now() - started);
    if (!service) throw new NotFoundException('Service not found');
    const session =
      service.nodeId && this.agent.getNodeSessionId(service.nodeId);
    if (!session || service.installStatus !== 'INSTALLED')
      throw new ConflictException('AGENT_WORKSPACE_UNAVAILABLE');
    const capabilities = this.agent.getNodeCapabilities(service.nodeId!);
    const operation =
      requested === 'runtime.metrics'
        ? capabilities.includes('service.metrics.v1')
          ? requested
          : 'runtime.status'
        : requested !== 'runtime.status' &&
            !capabilities.includes('service.runtime.reads.v2')
          ? 'runtime.status'
          : requested;
    const revision = `${service.updatedAt?.getTime()}:${service.eggConfiguration?.updatedAt?.getTime()}`;
    const key = `${serviceId}:${actorId}:${service.nodeId}:${session}:${administrative}:${operation}:${revision}`;
    const cached = this.runtimeCache.get(key);
    if (cached && cached.expires > Date.now())
      return cached.promise.then((value) => ({
        ...value,
        diagnostics: { cached: true },
      }));
    if (this.runtimeCache.size >= 128)
      this.runtimeCache.delete(this.runtimeCache.keys().next().value!);
    const entry = {
      expires: Number.POSITIVE_INFINITY,
      promise: Promise.resolve({} as Record<string, unknown>),
    };
    const promise = this.execute(
      actorId,
      serviceId,
      operation,
      {},
      administrative,
      undefined,
      undefined,
      timing,
    )
      .then((value) => {
        entry.expires =
          Date.now() + (operation === 'runtime.logs' ? 2000 : 5000);
        return value;
      })
      .catch((reason) => {
        if (this.runtimeCache.get(key) === entry) this.runtimeCache.delete(key);
        throw reason;
      });
    entry.promise = promise;
    this.runtimeCache.set(key, entry);
    return promise;
  }
  async execute(
    actorId: number,
    serviceId: string,
    operation: string,
    args: Record<string, unknown> = {},
    administrative = false,
    scheduleRunId?: string,
    supportAccess?: SupportWorkspaceAccess,
    timing?: WorkspaceTimingObserver,
  ): Promise<Record<string, unknown>> {
    validateWorkspaceRequest(operation, args);
    if (!isWorkspaceRead(operation))
      for (const key of this.runtimeCache.keys())
        if (key.startsWith(`${serviceId}:`)) this.runtimeCache.delete(key);
    if (this.waiting.size >= 64)
      throw new ServiceUnavailableException('Workspace is busy');
    const id = randomUUID();
    const preparedAt = performance.now();
    const row = await this.prisma.$transaction(async (tx) => {
      if (supportAccess) await lockSupportPlugin(tx);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({ where: { id: serviceId } });
      if (
        !service ||
        (!administrative && !supportAccess && service.userId !== actorId)
      )
        throw new NotFoundException('Service not found');
      if (supportAccess)
        await authorizeSupportWorkspace(
          tx,
          actorId,
          serviceId,
          operation,
          args,
          supportAccess,
          true,
          id,
        );
      if (service.installStatus !== 'INSTALLED' || !service.nodeId)
        throw new ConflictException(
          'Service environment must be installed first',
        );
      const sessionId = this.agent.getNodeSessionId(service.nodeId);
      if (
        !sessionId ||
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.workspace.v1')
      )
        throw new ConflictException('AGENT_WORKSPACE_UNAVAILABLE');
      if (
        operation === 'runtime.metrics' &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.metrics.v1')
      )
        throw new ConflictException('AGENT_METRICS_UNAVAILABLE');
      if (
        ['runtime.logs', 'runtime.preflight', 'runtime.network'].includes(
          operation,
        ) &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.runtime.reads.v2')
      )
        throw new ConflictException('AGENT_RUNTIME_READS_UNAVAILABLE');
      if (
        [
          'files.copy',
          'files.archive',
          'files.extract',
          'files.tree',
          'files.readChunk',
        ].includes(operation) &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.workspace.files.v2')
      )
        throw new ConflictException('AGENT_FILE_OPERATIONS_UNAVAILABLE');
      if (!isWorkspaceRead(operation)) {
        await assertScheduleReservation(
          tx,
          serviceId,
          scheduleRunId,
          actorId,
          service.nodeId,
        );
        if (
          await tx.job.count({
            where: {
              serviceId,
              status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
            },
          })
        )
          throw new ConflictException('An operation is active');
        if (
          await tx.serviceWorkspaceOperation.count({
            where: {
              serviceId,
              operation: { notIn: [...WORKSPACE_READS] },
              status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
            },
          })
        )
          throw new ConflictException('A workspace mutation is active');
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'SERVICE_WORKSPACE_REQUESTED',
            targetType: 'SERVICE',
            targetId: serviceId,
            metadata: {
              requestId: id,
              operation,
              path: typeof args.path === 'string' ? args.path : null,
            },
          },
        });
      }
      return tx.serviceWorkspaceOperation.create({
        data: {
          id,
          actorId,
          administrative,
          serviceId,
          nodeId: service.nodeId,
          sessionId,
          operation,
          status: 'SENT',
          expiresAt: new Date(Date.now() + 180000),
          requestEncrypted: encryptServiceEnvironment(
            `workspace:${serviceId}`,
            {
              payload: JSON.stringify(args),
              ...(supportAccess
                ? {
                    support: JSON.stringify({
                      ...supportAccess,
                      ownerId: service.userId,
                      auditVersion: 2,
                    }),
                  }
                : {}),
            },
          ),
        },
      });
    });
    timing?.('database', performance.now() - preparedAt);
    return new Promise((resolve, reject) => {
      const sentAt = performance.now();
      const done = (error?: unknown, value?: Record<string, unknown>) => {
        if (!isWorkspaceRead(operation))
          for (const key of this.runtimeCache.keys())
            if (key.startsWith(`${serviceId}:`)) this.runtimeCache.delete(key);
        timing?.('agentRoundTrip', performance.now() - sentAt);
        if (error instanceof Error) reject(error);
        else if (error !== undefined)
          reject(new ServiceUnavailableException('WORKSPACE_OPERATION_FAILED'));
        else resolve(value ?? {});
      };
      const timer = setTimeout(
        () => {
          this.waiting.delete(id);
          void this.prisma.serviceWorkspaceOperation
            .updateMany({
              where: { id, status: { in: ['SENT', 'EXECUTING'] } },
              data: { status: 'UNKNOWN', finishedAt: new Date() },
            })
            .then(async (changed) => {
              if (supportAccess && changed.count)
                await this.prisma.$transaction((tx) =>
                  finishSupportOperation(
                    tx,
                    id,
                    'UNKNOWN',
                    'WORKSPACE_OUTCOME_UNKNOWN',
                  ),
                );
            })
            .catch(() => {});
          done(
            new ConflictException(
              isWorkspaceRead(operation)
                ? 'WORKSPACE_TIMEOUT'
                : 'WORKSPACE_OUTCOME_UNKNOWN',
            ),
          );
        },
        operation.startsWith('backup.') ||
          ['files.copy', 'files.archive', 'files.extract'].includes(operation)
          ? 125000
          : 45000,
      );
      this.waiting.set(id, {
        resolve: (value) => done(undefined, value),
        reject: (error) => done(error),
        timer,
      });
      if (
        !this.agent.sendWorkspaceRequest(
          row.nodeId,
          row.sessionId,
          id,
          serviceId,
        )
      ) {
        clearTimeout(timer);
        this.waiting.delete(id);
        void this.prisma.serviceWorkspaceOperation
          .updateMany({
            where: { id, status: 'SENT' },
            data: { status: 'FAILED', finishedAt: new Date() },
          })
          .then(async (changed) => {
            if (supportAccess && changed.count)
              await this.prisma.$transaction((tx) =>
                finishSupportOperation(
                  tx,
                  id,
                  'FAILED',
                  'AGENT_WORKSPACE_UNAVAILABLE',
                ),
              );
          })
          .catch(() => {});
        done(new ConflictException('AGENT_WORKSPACE_UNAVAILABLE'));
      }
      // Read results are short lived; mutation records remain available for audit/reconciliation.
      void this.prisma.serviceWorkspaceOperation
        .deleteMany({
          where: {
            OR: [
              {
                operation: { in: [...WORKSPACE_READS] },
                createdAt: { lt: new Date(Date.now() - 300000) },
                status: { in: ['COMPLETED', 'FAILED', 'UNKNOWN'] },
              },
              {
                expiresAt: { lt: new Date(Date.now() - 7 * 86400000) },
                status: { in: ['COMPLETED', 'FAILED'] },
              },
            ],
          },
        })
        .catch(() => {});
    });
  }
  private supportContext(row: {
    serviceId: string;
    requestEncrypted: string | null;
  }): StoredSupportWorkspaceAccess | undefined {
    try {
      const value = decryptServiceEnvironment(
        `workspace:${row.serviceId}`,
        row.requestEncrypted,
      ).support;
      if (!value) return undefined;
      const parsed = JSON.parse(value) as StoredSupportWorkspaceAccess;
      if (
        !Number.isSafeInteger(parsed.ownerId) ||
        parsed.ownerId <= 0 ||
        ![parsed.ticketId, parsed.grantId].every(
          (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id),
        )
      )
        return undefined;
      return parsed;
    } catch {
      return undefined;
    }
  }
  private async authorize(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
  ) {
    if (
      !(await this.nodes.authenticateNode(nodeId, token)) ||
      !this.agent.isCurrentNodeSession(nodeId, sessionId)
    )
      throw new ForbiddenException('Invalid workspace session');
    const row = await this.prisma.serviceWorkspaceOperation.findUnique({
      where: { id },
      include: { service: { select: { nodeId: true, userId: true } } },
    });
    const supportAccess =
      row && !row.administrative && row.service.userId !== row.actorId
        ? this.supportContext(row)
        : undefined;
    if (
      !row ||
      row.nodeId !== nodeId ||
      row.sessionId !== sessionId ||
      row.service.nodeId !== nodeId ||
      (!row.administrative &&
        row.service.userId !== row.actorId &&
        (!supportAccess || supportAccess.ownerId !== row.service.userId)) ||
      row.expiresAt < new Date()
    )
      throw new ForbiddenException('Workspace request expired or reassigned');
    return { ...row, supportAccess };
  }
  async deliver(nodeId: string, token: string, sessionId: string, id: string) {
    const row = await this.authorize(nodeId, token, sessionId, id);
    const claimed = await this.prisma.$transaction(async (tx) => {
      if (row.supportAccess) await lockSupportPlugin(tx);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
      const current = await tx.service.findUnique({
        where: { id: row.serviceId },
      });
      if (
        !current ||
        current.nodeId !== nodeId ||
        (!row.administrative &&
          current.userId !== row.actorId &&
          current.userId !== row.supportAccess?.ownerId) ||
        !this.agent.isCurrentNodeSession(nodeId, sessionId)
      )
        throw new ForbiddenException('Workspace ownership changed');
      if (row.supportAccess) {
        const args = decodeWorkspaceArguments(
          decryptServiceEnvironment(
            `workspace:${row.serviceId}`,
            row.requestEncrypted,
          ).payload,
        );
        await authorizeSupportWorkspace(
          tx,
          row.actorId,
          row.serviceId,
          row.operation,
          args,
          row.supportAccess,
          false,
        );
      }
      return tx.serviceWorkspaceOperation.updateMany({
        where: { id, status: 'SENT' },
        data: { status: 'EXECUTING' },
      });
    });
    if (claimed.count !== 1)
      throw new ForbiddenException('Workspace request was already claimed');
    return {
      requestId: id,
      serviceId: row.serviceId,
      nodeId,
      operation: row.operation,
      args: decodeWorkspaceArguments(
        decryptServiceEnvironment(
          `workspace:${row.serviceId}`,
          row.requestEncrypted,
        ).payload,
      ),
    };
  }
  async complete(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
    result: Record<string, unknown>,
  ) {
    const row = await this.authorize(nodeId, token, sessionId, id);
    const encoded = JSON.stringify(result);
    const hash = createHash('sha256').update(encoded).digest('hex');
    if (row.status === 'COMPLETED' || row.status === 'FAILED') {
      if (row.resultHash !== hash)
        throw new ForbiddenException('Result mismatch');
      return { ok: true };
    }
    const busy =
      row.status === 'SENT' &&
      result.ok === false &&
      result.error === 'WORKSPACE_BUSY';
    if (!busy && !['EXECUTING', 'UNKNOWN'].includes(row.status))
      throw new ForbiddenException('Workspace request not executing');
    const success = result.ok === true;
    const updated = await this.prisma.$transaction(async (tx) => {
      if (row.supportAccess?.auditVersion === 2)
        await lockSupportAuditPlugin(tx);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
      const current = await tx.service.findUnique({
        where: { id: row.serviceId },
      });
      if (
        !current ||
        current.nodeId !== nodeId ||
        (!row.administrative &&
          current.userId !== row.actorId &&
          current.userId !== row.supportAccess?.ownerId) ||
        !this.agent.isCurrentNodeSession(nodeId, sessionId)
      )
        throw new ForbiddenException('Workspace ownership changed');
      const changed = await tx.serviceWorkspaceOperation.updateMany({
        where: {
          id,
          status: { in: busy ? ['SENT'] : ['EXECUTING', 'UNKNOWN'] },
        },
        data: {
          status: success ? 'COMPLETED' : 'FAILED',
          resultHash: hash,
          resultEncrypted: isWorkspaceRead(row.operation)
            ? null
            : encryptServiceEnvironment(`workspace:${row.serviceId}`, {
                payload: encoded,
              }),
          requestEncrypted: encryptServiceEnvironment(
            `workspace:${row.serviceId}`,
            {
              payload: JSON.stringify({
                redacted: true,
                operation: row.operation,
              }),
              ...(row.supportAccess
                ? { support: JSON.stringify(row.supportAccess) }
                : {}),
            },
          ),
          finishedAt: new Date(),
        },
      });
      if (changed.count && row.supportAccess?.auditVersion === 2)
        await finishSupportOperation(
          tx,
          id,
          success ? 'SUCCEEDED' : 'FAILED',
          result.error,
        );
      return changed;
    });
    if (updated.count !== 1)
      throw new ConflictException('Workspace result changed');
    const pending = this.waiting.get(id);
    if (pending) {
      clearTimeout(pending.timer);
      this.waiting.delete(id);
      if (success)
        pending.resolve((result.data ?? {}) as Record<string, unknown>);
      else
        pending.reject(
          new ConflictException(
            typeof result.error === 'string' &&
              /^[A-Z_]{1,64}$/.test(result.error)
              ? result.error
              : 'WORKSPACE_OPERATION_FAILED',
          ),
        );
    }
    return { ok: true };
  }
}
