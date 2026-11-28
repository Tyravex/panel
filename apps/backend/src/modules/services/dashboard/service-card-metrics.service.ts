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
  };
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
  }[] = [];
  private active = 0;
  private stopped = false;
  constructor(
    private readonly prisma: PrismaService,
    private readonly broker: ServiceWorkspaceBroker,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  onModuleDestroy() {
    this.stopped = true;
    for (const request of this.queue.splice(0))
      request.reject(new Error('METRICS_STOPPED'));
    this.cache.clear();
  }
  private schedule(
    work: () => Promise<Record<string, unknown>>,
    diagnostics: CardMetricsDiagnostics,
  ) {
    if (this.stopped || (this.active >= 6 && this.queue.length >= 48))
      return Promise.reject(new Error('METRICS_BUSY'));
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      const queuedAt = performance.now();
      const start = () => {
        if (this.stopped) {
          reject(new Error('METRICS_STOPPED'));
          return;
        }
        this.active++;
        diagnostics.queueMaxMs = Math.max(
          diagnostics.queueMaxMs,
          performance.now() - queuedAt,
        );
        diagnostics.workspaceReads++;
        void Promise.resolve()
          .then(work)
          .then(resolve, reject)
          .finally(() => {
            this.active--;
            if (!this.stopped) this.queue.shift()?.start();
          });
      };
      if (this.active < 6) start();
      else this.queue.push({ start, reject });
    });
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
          where: { id: { in: requested }, userId: ownerId },
          select: { id: true, nodeId: true, installStatus: true },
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
          if (service.installStatus !== 'INSTALLED')
            return unavailable(serviceId, 'not-installed');
          if (!service.nodeId || !this.agent.isNodeConnected(service.nodeId))
            return unavailable(serviceId, 'agent-offline');
          const session = this.agent.getNodeSessionId(service.nodeId);
          if (
            !session ||
            !this.agent
              .getNodeCapabilities(service.nodeId)
              .includes('service.workspace.v1')
          )
            return unavailable(serviceId);
          const key = `${ownerId}:${serviceId}:${service.nodeId}:${session}`;
          let entry = this.cache.get(key);
          if (!entry || (!entry.pending && entry.until <= Date.now())) {
            if (this.cache.size >= 256) {
              const evicted = [...this.cache].find(
                ([, value]) => !value.pending,
              )?.[0];
              if (evicted) this.cache.delete(evicted);
              else return unavailable(serviceId);
            }
            const previous = entry;
            const next: NonNullable<typeof entry> = {
              pending: true,
              until: 0,
              promise: Promise.resolve(unavailable(serviceId)),
              value: previous?.value,
              staleUntil: previous?.staleUntil ?? 0,
            };
            next.promise = this.schedule(
              () =>
                this.broker.metrics(ownerId, serviceId, diagnostics.observe),
              diagnostics,
            )
              .then(
                (result) => cardMetrics(serviceId, result),
                () => unavailable(serviceId),
              )
              .then((result) => {
                next.pending = false;
                next.until =
                  Date.now() +
                  (result.availability === 'available' ? 15000 : 2000);
                next.value = result;
                next.staleUntil =
                  result.availability === 'available' ? Date.now() + 30000 : 0;
                return result;
              });
            entry = next;
            this.cache.set(key, entry);
          } else diagnostics.cacheHits++;
          // Return a recent snapshot while refreshing, never a reading older than 30 seconds.
          if (
            entry.pending &&
            entry.value?.availability === 'available' &&
            entry.staleUntil > Date.now()
          ) {
            diagnostics.staleHits++;
            return entry.value;
          }
          return this.deadline(serviceId, entry.promise, diagnostics);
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
}
