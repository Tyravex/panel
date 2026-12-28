import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import type {
  DelegatedWorkspaceAccess,
  StoredDelegatedWorkspaceAccess,
} from '@/modules/plugins/sdk/backend-plugin';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { MinecraftToolRead } from '@shared/types';
import { performance } from 'node:perf_hooks';
import {
  administrativeWorkspacePermissions,
  assertDeferredServiceActor,
} from '../access/deferred-actor.policy';
import { assertWorkspaceServicePermission } from '../access/workspace-access.policy';
import { failUnclaimedSoftware } from '../software/operations/software-dispatch-recovery';
import { projectRuntimeResponse } from './runtime-response.projection';
import {
  authorizeWorkspaceMember,
  readDelegatedWorkspaceContext,
} from './workspace-authorization';
import type { WorkspaceBrokerContext } from './workspace-broker.types';
import { executeWorkspaceOperation } from './workspace-dispatch';
import {
  completeWorkspaceOperation,
  deliverWorkspaceOperation,
  recordWorkspaceProgress,
} from './workspace-results';
import type { WorkspaceTimingObserver } from './workspace-timing';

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
  /** All coordinators share these exact maps, transport and persistence instances. */
  private get operationContext(): WorkspaceBrokerContext {
    return {
      prisma: this.prisma,
      plugins: this.plugins,
      agent: this.agent,
      waiting: this.waiting,
      runtimeCache: this.runtimeCache,
      invalidate: (serviceId) => this.invalidate(serviceId),
      authorize: (nodeId, token, sessionId, id) =>
        this.authorize(nodeId, token, sessionId, id),
      authorizeMember: authorizeWorkspaceMember,
      projectRuntimeResult: (...args) => this.projectRuntimeResult(...args),
    };
  }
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
    return executeWorkspaceOperation(
      this.operationContext,
      actorId,
      serviceId,
      operation,
      args,
      administrative,
      scheduleRunId,
      delegatedAccess,
      timing,
      administrativeRequired,
    );
  }
  private delegatedContext(row: {
    serviceId: string;
    requestEncrypted: string | null;
  }): StoredDelegatedWorkspaceAccess | undefined {
    return readDelegatedWorkspaceContext(this.plugins, row);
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
    return authorizeWorkspaceMember(db, row, currentOwnerId);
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
    return deliverWorkspaceOperation(
      this.operationContext,
      nodeId,
      token,
      sessionId,
      id,
    );
  }
  async progress(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
    result: Record<string, unknown>,
  ) {
    return recordWorkspaceProgress(
      this.operationContext,
      nodeId,
      token,
      sessionId,
      id,
      result,
    );
  }
  async complete(
    nodeId: string,
    token: string,
    sessionId: string,
    id: string,
    result: Record<string, unknown>,
  ) {
    return completeWorkspaceOperation(
      this.operationContext,
      nodeId,
      token,
      sessionId,
      id,
      result,
    );
  }
}
