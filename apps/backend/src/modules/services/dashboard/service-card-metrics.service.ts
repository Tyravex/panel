import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  SERVICE_DASHBOARD_PAGE_SIZE,
  type ServiceCardMetrics,
  type EggManifest,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';
import { performance } from 'node:perf_hooks';
import { positiveInteger } from '@/prisma/database-pool.config';
import {
  operationalError,
  operationalId,
} from '@/infrastructure/observability/operational-error';
import { CardMetricsDiagnostics } from './card-metrics-diagnostics';
import { CardIconCache } from './card-icon-cache';
import { CardPlayersCache } from './card-players-cache';
import { projectCardMetrics } from './card-metrics-access';
import { resolveServiceAccess } from '../access/service-access.service';
import {
  cardPlayers,
  cardPlayersForProcess,
  cardServerIcon,
} from './card-minecraft-presentation';

const unavailable = (
  serviceId: string,
  availability: ServiceCardMetrics['availability'] = 'unavailable',
): ServiceCardMetrics => ({
  serviceId,
  availability,
  running: null,
  memoryBytes: null,
  cpuPercent: null,
  diskBytes: null,
  measuredAt: null,
});
export function cardMetrics(
  serviceId: string,
  value: Record<string, unknown>,
): ServiceCardMetrics {
  if (typeof value.running !== 'boolean') return unavailable(serviceId);
  const number = (key: string) =>
    typeof value[key] === 'number' &&
    Number.isFinite(value[key]) &&
    value[key] >= 0
      ? value[key]
      : null;
  const sampleAt =
    typeof value.sampledAt === 'string' ? Date.parse(value.sampledAt) : NaN;
  const unknownSample =
    value.metricsFresh === false ||
    (Number.isFinite(sampleAt) && Date.now() - sampleAt >= 15000);
  const observedAt =
    typeof value.measuredAt === 'string' ? Date.parse(value.measuredAt) : NaN;
  const startedAt =
    typeof value.startedAt === 'string' ? Date.parse(value.startedAt) : NaN;
  const validObservation =
    Number.isFinite(observedAt) &&
    observedAt > 0 &&
    observedAt <= Date.now() + 5000 &&
    observedAt > Date.now() - 30000;
  const validStart =
    value.running &&
    validObservation &&
    Number.isFinite(startedAt) &&
    startedAt > 0 &&
    startedAt <= observedAt;
  return {
    serviceId,
    availability: 'available',
    running: value.running,
    memoryBytes: unknownSample ? null : number('memoryBytes'),
    cpuPercent: unknownSample ? null : number('cpuPercent'),
    diskBytes: number('diskBytes'),
    measuredAt: Number.isFinite(sampleAt)
      ? new Date(sampleAt).toISOString()
      : new Date().toISOString(),
    startedAt: validStart ? new Date(startedAt).toISOString() : null,
    observedAt: validObservation ? new Date(observedAt).toISOString() : null,
  };
}
/** Cached resource samples keep their own age; a recent process check does not renew them. */
export function currentCardResources(
  value: ServiceCardMetrics,
): ServiceCardMetrics {
  const at = value.measuredAt ? Date.parse(value.measuredAt) : NaN;
  if (Number.isFinite(at) && at <= Date.now() + 5000 && Date.now() - at < 15000)
    return value;
  return { ...value, memoryBytes: null, cpuPercent: null };
}
@Injectable()
export class ServiceCardMetricsService implements OnModuleDestroy {
  private readonly logger = new Logger(ServiceCardMetricsService.name);
  private readonly slowMs = positiveInteger(
    process.env,
    'PERFORMANCE_SLOW_HTTP_MS',
    1000,
    1,
    600000,
  );
  private readonly cache = new Map<
    string,
    {
      promise: Promise<ServiceCardMetrics>;
      until: number;
      pending: boolean;
      value?: ServiceCardMetrics;
      staleUntil: number;
    }
  >();
  private readonly queue: {
    start: () => void;
    reject: (error: Error) => void;
    optional: boolean;
  }[] = [];
  private active = 0;
  private optionalActive = 0;
  private stopped = false;
  private readonly icons = new CardIconCache();
  private readonly players = new CardPlayersCache();
  private readonly stopInvalidation?: () => void;
  constructor(
    private readonly prisma: PrismaService,
    private readonly broker: ServiceWorkspaceBroker,
    private readonly agent: AgentWebSocketLifecycle,
  ) {
    this.stopInvalidation = this.broker.onInvalidated?.((id) => {
      this.icons.invalidate(id);
      this.players.invalidate(id);
      for (const key of this.cache.keys())
        if (key.split(':')[1] === id) this.cache.delete(key);
    });
  }
  onModuleDestroy() {
    this.stopped = true;
    this.stopInvalidation?.();
    this.icons.invalidate();
    this.players.invalidate();
    for (const request of this.queue.splice(0))
      request.reject(new Error('METRICS_STOPPED'));
    this.cache.clear();
  }
  private schedule(
    work: () => Promise<Record<string, unknown>>,
    diagnostics: CardMetricsDiagnostics,
    optional = false,
  ) {
    if (this.stopped) return Promise.reject(new Error('METRICS_BUSY'));
    if (this.queue.length >= 48 && (optional || this.active >= 6)) {
      const disposable = !optional
        ? this.queue.findIndex((request) => request.optional)
        : -1;
      if (disposable < 0) return Promise.reject(new Error('METRICS_BUSY'));
      this.queue.splice(disposable, 1)[0].reject(new Error('METRICS_BUSY'));
    }
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const queuedAt = performance.now();
      const start = () => {
        if (this.stopped) {
          reject(new Error('METRICS_STOPPED'));
          return;
        }
        this.active++;
        if (optional) this.optionalActive++;
        diagnostics.observeQueue(optional, performance.now() - queuedAt);
        diagnostics.workspaceReads++;
        void Promise.resolve()
          .then(work)
          .then(resolve, reject)
          .finally(() => {
            this.active--;
            if (optional) this.optionalActive--;
            this.drain();
          });
      };
      if (!optional && this.active < 6) start();
      else {
        const request = { start, reject, optional };
        const nextOptional = this.queue.findIndex((entry) => entry.optional);
        if (!optional && nextOptional >= 0)
          this.queue.splice(nextOptional, 0, request);
        else this.queue.push(request);
        if (optional) queueMicrotask(() => this.drain());
      }
    });
  }
  private drain() {
    while (!this.stopped && this.active < 6) {
      const index = this.queue.findIndex(
        (request) => !request.optional || this.optionalActive < 1,
      );
      if (index < 0) return;
      this.queue.splice(index, 1)[0].start();
    }
  }
  private async deadline(
    serviceId: string,
    work: Promise<ServiceCardMetrics>,
    diagnostics: CardMetricsDiagnostics,
  ) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        work,
        new Promise<ServiceCardMetrics>((resolve) => {
          timer = setTimeout(() => {
            diagnostics.deadlines++;
            resolve(unavailable(serviceId));
          }, 5000);
          timer.unref();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  async read(ownerId: number, body: unknown, requestId?: string) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).join(',') !== 'ids'
    )
      throw new BadRequestException('INVALID_SERVICE_METRICS_REQUEST');
    const ids = (body as { ids?: unknown }).ids;
    if (
      !Array.isArray(ids) ||
      ids.length > SERVICE_DASHBOARD_PAGE_SIZE ||
      !ids.length ||
      ids.some(
        (id) => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id),
      ) ||
      new Set(ids).size !== ids.length
    )
      throw new BadRequestException('INVALID_SERVICE_METRICS_REQUEST');
    const requested = ids as string[];
    const diagnostics = new CardMetricsDiagnostics();
    let failure: ReturnType<typeof operationalError> | undefined;
    try {
      const databaseStarted = performance.now();
      const services = await this.prisma.service
        .findMany({
          where: {
            id: { in: requested },
            OR: [
              { userId: ownerId },
              {
                members: {
                  some: {
                    userId: ownerId,
                    permissions: { has: 'service:view' },
                    user: { isActive: true },
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            nodeId: true,
            installStatus: true,
            egg: { select: { manifest: true } },
            jobs: {
              where: {
                status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
              },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                id: true,
                type: true,
                status: true,
                agentCommands: {
                  where: { status: 'UNKNOWN' },
                  take: 1,
                  select: { id: true },
                },
              },
            },
          },
        })
        .finally(() =>
          diagnostics.observe('database', performance.now() - databaseStarted),
        );
      if (services.length !== requested.length)
        throw new NotFoundException('Service not found');
      const byId = new Map(services.map((service) => [service.id, service]));
      return await Promise.all(
        requested.map(async (serviceId) => {
          const service = byId.get(serviceId)!;
          const access = await resolveServiceAccess(
            this.prisma,
            ownerId,
            serviceId,
            'service:view',
          );
          const job = service.jobs?.[0];
          const activeOperation = job
            ? {
                id: job.id,
                type: job.type,
                status: job.status,
                outcomeUnknown: !!job.agentCommands?.length,
              }
            : null;
          const isMinecraft =
            (service.egg?.manifest as unknown as EggManifest | undefined)
              ?.catalog?.install?.mode === 'minecraft';
          const withOperation = (value: ServiceCardMetrics) =>
            projectCardMetrics(
              {
                ...value,
                activeOperation,
                ...(isMinecraft && !value.minecraft
                  ? { minecraft: { players: null, icon: null } }
                  : {}),
              },
              access.permissions,
            );
          if (service.installStatus !== 'INSTALLED')
            return withOperation(unavailable(serviceId, 'not-installed'));
          if (!service.nodeId || !this.agent.isNodeConnected(service.nodeId))
            return withOperation(unavailable(serviceId, 'agent-offline'));
          const session = this.agent.getNodeSessionId(service.nodeId);
          if (
            !session ||
            !this.agent
              .getNodeCapabilities(service.nodeId)
              .includes('service.workspace.v1')
          )
            return withOperation(unavailable(serviceId));
          const scope = [
            'service:resources:view',
            'service:minecraft:players:view',
            'service:appearance:view',
          ]
            .map((permission) =>
              access.permissions.includes(permission as never) ? '1' : '0',
            )
            .join('');
          const key = `${ownerId}:${serviceId}:${service.nodeId}:${session}:${scope}`;
          let entry = this.cache.get(key);
          if (!entry || (!entry.pending && entry.until <= Date.now())) {
            if (this.cache.size >= 256) {
              const evicted = [...this.cache].find(
                ([, value]) => !value.pending,
              )?.[0];
              if (evicted) this.cache.delete(evicted);
              else return withOperation(unavailable(serviceId));
            }
            const previous = entry;
            const next: NonNullable<typeof entry> = {
              pending: true,
              until: 0,
              promise: Promise.resolve(unavailable(serviceId)),
              value: previous?.value,
              staleUntil: previous?.staleUntil ?? 0,
            };
            next.promise = diagnostics
              .measure(
                'resources',
                this.schedule(
                  () =>
                    this.broker.metrics(
                      ownerId,
                      serviceId,
                      diagnostics.observerFor('resources'),
                    ),
                  diagnostics,
                ),
              )
              .then(
                (result) => cardMetrics(serviceId, result),
                () => unavailable(serviceId),
              )
              .then((result) => {
                next.pending = false;
                next.until =
                  Date.now() +
                  // Refresh the server snapshot before the client's 15-second poll.
                  (result.availability === 'available' ? 12000 : 2000);
                next.value = result;
                next.staleUntil =
                  result.availability === 'available' ? Date.now() + 30000 : 0;
                return result;
              });
            entry = next;
            this.cache.set(key, entry);
          } else diagnostics.cacheHits++;
          // Optional Minecraft reads start alongside telemetry, not after it.
          const presentation = (running?: boolean | null) =>
            this.presentation(
              ownerId,
              serviceId,
              service.egg?.manifest as unknown as EggManifest | undefined,
              service.nodeId!,
              diagnostics,
              key,
              access.permissions,
              running,
            );
          // Start warming optional data, but do not put it on the response critical path.
          presentation();
          // Prefer the in-flight refresh over a process observation near its next poll.
          // Legacy resource-only snapshots retain the existing bounded stale fallback.
          const previousObservation = entry.value?.observedAt;
          const processStillRecent =
            !previousObservation ||
            Date.now() - Date.parse(previousObservation) < 12000;
          let telemetry: Promise<ServiceCardMetrics>;
          if (
            entry.pending &&
            entry.value?.availability === 'available' &&
            entry.staleUntil > Date.now() &&
            processStillRecent
          ) {
            diagnostics.staleHits++;
            telemetry = Promise.resolve(entry.value);
          } else {
            telemetry = this.deadline(serviceId, entry.promise, diagnostics);
          }
          const value = currentCardResources(await telemetry);
          const minecraft = presentation(value.running);
          if (
            minecraft &&
            access.permissions.includes('service:minecraft:players:view')
          )
            minecraft.players = cardPlayersForProcess(
              minecraft.players,
              value.running,
              value.observedAt,
            );
          const currentAccess = await resolveServiceAccess(
            this.prisma,
            ownerId,
            serviceId,
            'service:view',
          );
          if (this.cache.get(key) !== entry)
            return withOperation(unavailable(serviceId));
          return projectCardMetrics(
            withOperation({
              ...value,
              ...(minecraft ? { minecraft } : {}),
            }),
            currentAccess.permissions,
          );
        }),
      );
    } catch (error) {
      failure = operationalError(error);
      throw error;
    } finally {
      if (diagnostics.durationMs >= this.slowMs || diagnostics.deadlines) {
        this.logger.warn(
          JSON.stringify({
            event: 'service_dashboard_metrics_slow',
            requestId: operationalId(requestId),
            serviceCount: requested.length,
            ...diagnostics.snapshot(),
            ...failure,
          }),
        );
      }
    }
  }
  private presentation(
    ownerId: number,
    id: string,
    manifest: EggManifest | undefined,
    nodeId: string,
    diagnostics: CardMetricsDiagnostics,
    cacheKey: string,
    permissions: readonly string[],
    running?: boolean | null,
  ): ServiceCardMetrics['minecraft'] {
    if (manifest?.catalog?.install?.mode !== 'minecraft') return undefined;
    if (
      !this.agent
        .getNodeCapabilities(nodeId)
        .includes('service.minecraft.tools.v1')
    )
      return { players: null, icon: null };
    const read = (operation: 'minecraft.status.read' | 'minecraft.icon.read') =>
      diagnostics.measure(
        operation === 'minecraft.status.read'
          ? 'minecraftStatus'
          : 'minecraftIcon',
        this.schedule(
          () =>
            this.broker.readRuntime(
              ownerId,
              id,
              operation,
              false,
              diagnostics.observerFor(
                operation === 'minecraft.status.read'
                  ? 'minecraftStatus'
                  : 'minecraftIcon',
              ),
            ),
          diagnostics,
          true,
        ),
      );
    const playerState = permissions.includes('service:minecraft:players:view')
      ? this.players.read(
          cacheKey,
          id,
          async () => {
            const value = await read('minecraft.status.read');
            if (!value) throw new Error('PLAYERS_READ_UNAVAILABLE');
            return cardPlayers(value);
          },
          running,
        )
      : { players: null, refreshing: false };
    const icon = permissions.includes('service:appearance:view')
      ? this.icons.read(cacheKey, id, async () => {
          const value = await read('minecraft.icon.read');
          if (!value) throw new Error('ICON_READ_UNAVAILABLE');
          return cardServerIcon(value);
        })
      : null;
    return {
      players: playerState.players,
      icon,
      ...(playerState.refreshing ||
      (permissions.includes('service:appearance:view') &&
        this.icons.isRefreshing(cacheKey))
        ? { refreshing: true }
        : {}),
    };
  }
}
