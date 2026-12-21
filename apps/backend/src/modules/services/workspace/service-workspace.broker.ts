import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import { resolveServiceAccess } from '../access/service-access.service';
import {
  assertDeferredServiceActor,
  administrativeWorkspacePermissions,
} from '../access/deferred-actor.policy';
import {
  assertWorkspaceServicePermission,
  workspacePermissions,
} from '../access/workspace-access.policy';
import {
  bindSoftwarePlan,
  projectSoftwareResult,
} from '../software/operations/software-binding';
import { assertSoftwareIdle } from '../software/operations/software-reservation';
import type { MinecraftToolRead } from '@shared/types';
import { failUnclaimedSoftware } from '../software/operations/software-dispatch-recovery';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import type {
  DelegatedWorkspaceAccess,
  StoredDelegatedWorkspaceAccess,
} from '@/modules/plugins/sdk/backend-plugin';
import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Optional,
  NotFoundException,
  OnModuleInit,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { WorkspaceTimingObserver } from './workspace-timing';
import { decodeWorkspaceArguments } from './workspace-arguments';
import { projectRuntimeResponse } from './runtime-response.projection';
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
  private readonly invalidationListeners = new Set<
    (serviceId: string) => void
  >();
  onInvalidated(listener: (serviceId: string) => void) {
    this.invalidationListeners.add(listener);
    return () => this.invalidationListeners.delete(listener);
  }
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
    @Optional() private readonly pluginRuntime?: PluginRuntimeService,
  ) {}
  private fallbackPlugins?: PluginRuntimeService;
  private get plugins() {
    return (
      this.pluginRuntime ??
      (this.fallbackPlugins ??= new PluginRuntimeService(this.prisma))
    );
  }
  async onModuleInit() {
    // A restart must never replay a filesystem mutation with an uncertain outcome.
    await failUnclaimedSoftware(this.prisma);
    if (this.prisma.serviceSoftwareOperation && this.prisma.$queryRaw) {
      const ready = await this.prisma.$queryRaw<
        Array<{ ready: boolean }>
      >`SELECT to_regclass('public."ServiceSoftwareOperation"') IS NOT NULL AS ready`;
      if (ready[0]?.ready)
        await this.prisma.serviceSoftwareOperation.updateMany({
          where: { status: 'EXECUTING' },
          data: {
            status: 'UNKNOWN',
            phase: 'UNKNOWN',
            errorCode: 'SOFTWARE_OUTCOME_UNKNOWN',
          },
        });
    }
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
  invalidate(serviceId: string) {
    for (const listener of this.invalidationListeners) listener(serviceId);
    for (const key of this.runtimeCache.keys())
      if (key.startsWith(`${serviceId}:`)) this.runtimeCache.delete(key);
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
      | 'runtime.network'
      | 'software.detect'
      | MinecraftToolRead,
    administrative = false,
    timing?: WorkspaceTimingObserver,
  ): Promise<Record<string, unknown>> {
    const started = performance.now();
    await assertWorkspaceServicePermission(
      this.prisma,
      actorId,
      serviceId,
      requested,
      {},
      administrative,
    );
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId },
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
    if (
      requested.startsWith('minecraft.') &&
      !capabilities.includes('service.minecraft.tools.v1')
    )
      throw new ConflictException('MC_AGENT_UNAVAILABLE');
    const operation = requested.startsWith('minecraft.')
      ? requested
      : requested === 'software.detect'
        ? capabilities.includes('service.software.v1')
          ? requested
          : 'runtime.status'
        : requested === 'runtime.metrics'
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
      return cached.promise.then(async (value) => {
        await assertDeferredServiceActor(
          this.prisma,
          actorId,
          administrative ? administrativeWorkspacePermissions(requested) : [],
        );
        await assertWorkspaceServicePermission(
          this.prisma,
          actorId,
          serviceId,
          requested,
          {},
          administrative,
        );
        return this.projectRuntimeResult(
          actorId,
          serviceId,
          requested,
          { ...value, diagnostics: { cached: true } },
          administrative,
        );
      });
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
      administrative
        ? administrativeWorkspacePermissions(requested)
        : undefined,
    )
      .then((value) => {
        entry.expires =
          Date.now() +
          (operation === 'runtime.logs'
            ? 2000
            : operation === 'minecraft.icon.read'
              ? 60000
              : 5000);
        return value;
      })
      .catch((reason) => {
        if (this.runtimeCache.get(key) === entry) this.runtimeCache.delete(key);
        throw reason;
      });
    entry.promise = promise;
    this.runtimeCache.set(key, entry);
    return promise.then((value) =>
      this.projectRuntimeResult(
        actorId,
        serviceId,
        requested,
        value,
        administrative,
      ),
    );
  }
  private async projectRuntimeResult(
    actorId: number,
    serviceId: string,
    operation: string,
    value: Record<string, unknown>,
    administrative: boolean,
    delegatedAccess?: DelegatedWorkspaceAccess,
    administrativeRequired?: readonly string[],
  ) {
    if (
      ![
        'runtime.status',
        'runtime.metrics',
        'runtime.logs',
        'runtime.preflight',
        'runtime.network',
      ].includes(operation)
    )
      return value;
    // The provider controls projection independently of the host administrative permissions.
    if (delegatedAccess)
      return projectRuntimeResponse(
        operation,
        value,
        this.plugins.workspaceProjection(delegatedAccess),
      );
    await assertDeferredServiceActor(
      this.prisma,
      actorId,
      administrative
        ? (administrativeRequired ??
            administrativeWorkspacePermissions(operation))
        : [],
    );
    const access = await assertWorkspaceServicePermission(
      this.prisma,
      actorId,
      serviceId,
      operation,
      {},
      administrative,
    );
    return projectRuntimeResponse(operation, value, access.permissions);
  }
  async execute(
    actorId: number,
    serviceId: string,
    operation: string,
    args: Record<string, unknown> = {},
    administrative = false,
    scheduleRunId?: string,
    delegatedAccess?: DelegatedWorkspaceAccess,
    timing?: WorkspaceTimingObserver,
    administrativeRequired?: readonly string[],
  ): Promise<Record<string, unknown>> {
    validateWorkspaceRequest(operation, args);
    if (!isWorkspaceRead(operation)) this.invalidate(serviceId);
    if (this.waiting.size >= 64)
      throw new ServiceUnavailableException('Workspace is busy');
    const id = randomUUID();
    const preparedAt = performance.now();
    const row = await this.prisma.$transaction(async (tx) => {
      if (delegatedAccess)
        await this.plugins.lockWorkspace(tx, delegatedAccess);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({ where: { id: serviceId } });
      if (!service) throw new NotFoundException('Service not found');
      if (!delegatedAccess)
        await assertWorkspaceServicePermission(
          tx,
          actorId,
          serviceId,
          operation,
          args,
          administrative,
        );
      if (delegatedAccess)
        await this.plugins.authorizeWorkspace(
          tx,
          actorId,
          serviceId,
          operation,
          args,
          delegatedAccess,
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
        ['runtime.input', 'runtime.console'].includes(operation) &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.console.input.v1')
      )
        throw new ConflictException('SERVICE_CONSOLE_INPUT_UNAVAILABLE');
      if (
        (['backup.check', 'backup.prune'].includes(operation) ||
          (operation === 'backup.create' &&
            args.backupProvider === 'restic')) &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.backups.storage.v1')
      )
        throw new ConflictException('BACKUP_ENGINE_UNAVAILABLE');
      if (
        operation.startsWith('software.') &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.software.v1')
      )
        throw new ConflictException('SOFTWARE_AGENT_UNAVAILABLE');
      if (
        operation.startsWith('minecraft.') &&
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.minecraft.tools.v1')
      )
        throw new ConflictException('MC_AGENT_UNAVAILABLE');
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
        if (
          operation !== 'software.apply' &&
          operation !== 'minecraft.recovery.acknowledge'
        )
          await assertSoftwareIdle(tx, serviceId);
        await assertScheduleReservation(
          tx,
          serviceId,
          scheduleRunId,
          service.userId ?? undefined,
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
      const boundArgs =
        operation === 'software.apply'
          ? await bindSoftwarePlan(tx, actorId, service, args.planId, id)
          : operation === 'minecraft.recovery.acknowledge'
            ? {
                tool: {
                  ...(args.tool as Record<string, unknown>),
                  requestIds: (
                    await tx.serviceWorkspaceOperation.findMany({
                      where: {
                        serviceId,
                        operation: {
                          startsWith: 'minecraft.',
                          notIn: [...WORKSPACE_READS],
                        },
                        status: 'UNKNOWN',
                      },
                      select: { id: true },
                      take: 32,
                    })
                  ).map((row) => row.id),
                },
              }
            : args;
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
          expiresAt: new Date(
            Date.now() +
              (operation === 'software.apply' || operation.startsWith('backup.')
                ? 960000
                : 180000),
          ),
          requestEncrypted: encryptServiceEnvironment(
            `workspace:${serviceId}`,
            {
              payload: JSON.stringify(boundArgs),
              access: JSON.stringify({
                ownerId: service.userId,
                required: workspacePermissions(operation, args),
                ...(administrative
                  ? {
                      administrativeRequired:
                        administrativeRequired ??
                        administrativeWorkspacePermissions(
                          operation,
                          boundArgs,
                        ),
                    }
                  : {}),
              }),
              ...(delegatedAccess
                ? {
                    extension: JSON.stringify({
                      ...delegatedAccess,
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
    return new Promise<Record<string, unknown>>((resolve, reject) => {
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
          void (
            operation === 'software.apply'
              ? failUnclaimedSoftware(this.prisma, id)
              : Promise.resolve()
          )
            .then(() =>
              this.prisma.serviceWorkspaceOperation.updateMany({
                where: { id, status: { in: ['SENT', 'EXECUTING'] } },
                data: { status: 'UNKNOWN', finishedAt: new Date() },
              }),
            )
            .then(async (changed) => {
              if (delegatedAccess && changed.count)
                await this.prisma.$transaction((tx) =>
                  this.plugins.finishWorkspace(
                    tx,
                    delegatedAccess,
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
        operation === 'software.apply' || operation.startsWith('backup.')
          ? 920000
          : ['files.copy', 'files.archive', 'files.extract'].includes(operation)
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
        if (operation === 'software.apply') {
          void failUnclaimedSoftware(this.prisma, id)
            .catch(() => {})
            .then(() =>
              done(new ConflictException('AGENT_WORKSPACE_UNAVAILABLE')),
            );
          return;
        }
        void this.prisma.serviceWorkspaceOperation
          .updateMany({
            where: { id, status: 'SENT' },
            data: { status: 'FAILED', finishedAt: new Date() },
          })
          .then(async (changed) => {
            if (delegatedAccess && changed.count)
              await this.prisma.$transaction((tx) =>
                this.plugins.finishWorkspace(
                  tx,
                  delegatedAccess,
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
    }).then((value) =>
      this.projectRuntimeResult(
        actorId,
        serviceId,
        operation,
        value,
        administrative,
        delegatedAccess,
        administrativeRequired,
      ),
    );
  }
  private delegatedContext(row: {
    serviceId: string;
    requestEncrypted: string | null;
  }): StoredDelegatedWorkspaceAccess | undefined {
    const envelope = decryptServiceEnvironment(
      `workspace:${row.serviceId}`,
      row.requestEncrypted,
    );
    return this.plugins.restoreWorkspace(envelope);
  }
  private async authorizeMember(
    db: import('../access/service-access.service').AccessDatabase &
      Pick<import('@prisma/client').Prisma.TransactionClient, 'user'>,
    row: {
      actorId: number;
      serviceId: string;
      administrative: boolean;
      operation: string;
      requestEncrypted: string | null;
    },
    currentOwnerId: number | null,
  ) {
    const envelope = decryptServiceEnvironment(
      `workspace:${row.serviceId}`,
      row.requestEncrypted,
    );
    const stored = envelope.access;
    const context = stored
      ? (JSON.parse(stored) as {
          ownerId?: number;
          required?: unknown;
          administrativeRequired?: unknown;
        })
      : undefined;
    const globalRequired = row.administrative
      ? (context?.administrativeRequired ??
        administrativeWorkspacePermissions(
          row.operation,
          decodeWorkspaceArguments(envelope.payload),
        ))
      : [];
    if (
      !Array.isArray(globalRequired) ||
      globalRequired.some((key) => typeof key !== 'string') ||
      (row.administrative && !globalRequired.length)
    )
      throw new ForbiddenException('SERVICE_ACTOR_ACCESS_REVOKED');
    await assertDeferredServiceActor(
      db,
      row.actorId,
      globalRequired as string[],
    );
    if (!stored) {
      // Requests created before scoped access may only be completed by their owner.
      if (!row.administrative && row.actorId !== currentOwnerId)
        throw new ForbiddenException('Workspace ownership changed');
      return;
    }
    if (
      !context ||
      context.ownerId !== currentOwnerId ||
      !Array.isArray(context.required) ||
      context.required.some((key) => typeof key !== 'string')
    )
      throw new ForbiddenException('Workspace ownership changed');
    await resolveServiceAccess(
      db,
      row.actorId,
      row.serviceId,
      context.required as string[],
      row.administrative,
    );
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
    const delegatedAccess =
      row && !row.administrative && row.service.userId !== row.actorId
        ? this.delegatedContext(row)
        : undefined;
    if (
      !row ||
      row.nodeId !== nodeId ||
      row.sessionId !== sessionId ||
      row.service.nodeId !== nodeId ||
      row.expiresAt < new Date()
    )
      throw new ForbiddenException('Workspace request expired or reassigned');
    if (!delegatedAccess)
      await this.authorizeMember(this.prisma, row, row.service.userId);
    else if (delegatedAccess.ownerId !== row.service.userId)
      throw new ForbiddenException('Workspace ownership changed');
    return { ...row, delegatedAccess };
  }
  async deliver(nodeId: string, token: string, sessionId: string, id: string) {
    const row = await this.authorize(nodeId, token, sessionId, id);
    const claimed = await this.prisma.$transaction(async (tx) => {
      if (row.delegatedAccess)
        await this.plugins.lockWorkspace(tx, row.delegatedAccess);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
      const current = await tx.service.findUnique({
        where: { id: row.serviceId },
      });
      if (
        !current ||
        current.nodeId !== nodeId ||
        !this.agent.isCurrentNodeSession(nodeId, sessionId)
      )
        throw new ForbiddenException('Workspace ownership changed');
      if (!row.delegatedAccess)
        await this.authorizeMember(tx, row, current.userId);
      else if (current.userId !== row.delegatedAccess.ownerId)
        throw new ForbiddenException('Workspace ownership changed');
      if (row.delegatedAccess) {
        const args = decodeWorkspaceArguments(
          decryptServiceEnvironment(
            `workspace:${row.serviceId}`,
            row.requestEncrypted,
          ).payload,
        );
        await this.plugins.authorizeWorkspace(
          tx,
          row.actorId,
          row.serviceId,
          row.operation,
          args,
          row.delegatedAccess,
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
  async progress(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
    result: Record<string, unknown>,
  ) {
    const row = await this.authorize(nodeId, token, sessionId, id);
    const data = result.data as Record<string, unknown> | undefined;
    if (
      row.operation !== 'software.apply' ||
      row.status !== 'EXECUTING' ||
      !data ||
      typeof data.phase !== 'string' ||
      ![
        'STOPPING',
        'BACKUP',
        'DOWNLOAD',
        'INSTALL',
        'VERIFY',
        'STARTING',
        'RESTORING',
      ].includes(data.phase) ||
      !Number.isInteger(data.progress) ||
      Number(data.progress) < 5 ||
      Number(data.progress) > 95
    )
      throw new BadRequestException('Invalid software progress');
    await this.prisma.serviceSoftwareOperation.updateMany({
      where: {
        workspaceRequestId: id,
        serviceId: row.serviceId,
        status: 'EXECUTING',
        progress: { lte: Number(data.progress) },
      },
      data: { phase: data.phase, progress: Number(data.progress) },
    });
    return { ok: true };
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
      if (row.delegatedAccess?.auditVersion === 2)
        await this.plugins.lockWorkspace(tx, row.delegatedAccess, true);
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${row.serviceId} FOR UPDATE`;
      const current = await tx.service.findUnique({
        where: { id: row.serviceId },
      });
      if (
        !current ||
        current.nodeId !== nodeId ||
        !this.agent.isCurrentNodeSession(nodeId, sessionId)
      )
        throw new ForbiddenException('Workspace ownership changed');
      if (!row.delegatedAccess)
        await this.authorizeMember(tx, row, current.userId);
      else {
        if (current.userId !== row.delegatedAccess.ownerId)
          throw new ForbiddenException('Workspace ownership changed');
        await this.plugins.authorizeWorkspace(
          tx,
          row.actorId,
          row.serviceId,
          row.operation,
          decodeWorkspaceArguments(
            decryptServiceEnvironment(
              `workspace:${row.serviceId}`,
              row.requestEncrypted,
            ).payload,
          ),
          row.delegatedAccess,
          false,
        );
      }
      const changed = await tx.serviceWorkspaceOperation.updateMany({
        where: {
          id,
          status: { in: busy ? ['SENT'] : ['EXECUTING', 'UNKNOWN'] },
        },
        data: {
          status: success
            ? 'COMPLETED'
            : row.operation.startsWith('minecraft.') &&
                result.error === 'MC_OUTCOME_UNKNOWN'
              ? 'UNKNOWN'
              : 'FAILED',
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
              ...(decryptServiceEnvironment(
                `workspace:${row.serviceId}`,
                row.requestEncrypted,
              ).access
                ? {
                    access: decryptServiceEnvironment(
                      `workspace:${row.serviceId}`,
                      row.requestEncrypted,
                    ).access,
                  }
                : {}),
              ...(row.delegatedAccess
                ? { extension: JSON.stringify(row.delegatedAccess) }
                : {}),
            },
          ),
          finishedAt: new Date(),
        },
      });
      if (changed.count && row.delegatedAccess?.auditVersion === 2)
        await this.plugins.finishWorkspace(
          tx,
          row.delegatedAccess,
          id,
          success ? 'SUCCEEDED' : 'FAILED',
          result.error,
        );
      if (changed.count && row.operation === 'software.apply')
        await projectSoftwareResult(tx, id, row.serviceId, result);
      return changed;
    });
    if (updated.count !== 1)
      throw new ConflictException('Workspace result changed');
    if (!isWorkspaceRead(row.operation)) this.invalidate(row.serviceId);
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
