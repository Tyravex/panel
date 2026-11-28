import type { PrismaService } from '@/prisma/prisma.service';
import { Logger } from '@nestjs/common';
import type { WorkspaceTimingObserver } from '../../workspace/workspace-timing';
import type { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import {
  cardMetrics,
  ServiceCardMetricsService,
} from '../service-card-metrics.service';

describe('Batched service card telemetry', () => {
  const findMany = jest.fn(),
    status = jest.fn(),
    connected = jest.fn(),
    session = jest.fn(),
    capabilities = jest.fn();
  let metrics: ServiceCardMetricsService;
  const record = (id = 'service-1') => ({
    id,
    nodeId: 'node-1',
    installStatus: 'INSTALLED',
  });
  beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([record()]);
    status.mockResolvedValue({
      running: true,
      memoryBytes: 0,
      cpuPercent: 3.5,
      diskBytes: 128,
      logs: 'must-not-leak',
      environment: 'secret',
    });
    connected.mockReturnValue(true);
    session.mockReturnValue('session-1');
    capabilities.mockReturnValue(['service.workspace.v1']);
    metrics = new ServiceCardMetricsService(
      { service: { findMany } } as unknown as PrismaService,
      { metrics: status } as unknown as ServiceWorkspaceBroker,
      {
        isNodeConnected: connected,
        getNodeSessionId: session,
        getNodeCapabilities: capabilities,
      } as unknown as AgentWebSocketLifecycle,
    );
  });
  afterEach(() => {
    metrics.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  it('coalesces concurrent reads but still checks ownership on every request', async () => {
    const results = await Promise.all([
      metrics.read(7, { ids: ['service-1'] }),
      metrics.read(7, { ids: ['service-1'] }),
    ]);
    expect(status).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['service-1'] }, userId: 7 },
      }),
    );
    expect(results[0][0]).toMatchObject({
      serviceId: 'service-1',
      availability: 'available',
      memoryBytes: 0,
    });
    expect(JSON.stringify(results)).not.toMatch(/logs|environment|secret/);
    findMany.mockResolvedValue([]);
    await expect(metrics.read(8, { ids: ['service-1'] })).rejects.toThrow(
      'Service not found',
    );
    expect(status).toHaveBeenCalledTimes(1);
  });
  it('invalidates the metrics cache when the agent session changes', async () => {
    await metrics.read(7, { ids: ['service-1'] });
    session.mockReturnValue('session-2');
    await metrics.read(7, { ids: ['service-1'] });
    expect(status).toHaveBeenCalledTimes(2);
  });
  it('returns a recent snapshot while refreshing and refuses it after the 30-second age limit', async () => {
    jest.useFakeTimers();
    const first = await metrics.read(7, { ids: ['service-1'] });
    let resolve!: (value: Record<string, unknown>) => void;
    status.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await jest.advanceTimersByTimeAsync(15001);
    expect(await metrics.read(7, { ids: ['service-1'] })).toEqual(first);
    expect(status).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(15000);
    const expired = metrics.read(7, { ids: ['service-1'] });
    await jest.advanceTimersByTimeAsync(5001);
    expect((await expired)[0].availability).toBe('unavailable');
    resolve({ running: false, memoryBytes: 0 });
    await jest.advanceTimersByTimeAsync(0);
    expect((await metrics.read(7, { ids: ['service-1'] }))[0]).toMatchObject({
      running: false,
      memoryBytes: 0,
    });
  });
  it('logs correlated timing stages without agent payloads or exception messages', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    Object.defineProperty(metrics, 'slowMs', { value: 0 });
    status.mockImplementation(
      (_owner: number, _id: string, observe: WorkspaceTimingObserver) => {
        observe('database', 12);
        observe('agentRoundTrip', 450);
        return Promise.resolve({
          running: true,
          memoryBytes: 123,
          logs: 'secret-log',
          environment: 'secret-token',
        });
      },
    );
    const requestId = '8f4c33ae-1ed7-498b-9e32-5835355e6aec';
    await metrics.read(7, { ids: ['service-1'] }, requestId);
    const entry = JSON.parse(String(warn.mock.calls[0][0])) as Record<
      string,
      unknown
    >;
    expect(entry).toMatchObject({
      requestId,
      serviceCount: 1,
      agentRoundTripMaxMs: 450,
      workspaceReads: 1,
      deadlines: 0,
    });
    expect(entry.databaseTotalMs).toEqual(expect.any(Number));
    expect(JSON.stringify(entry)).not.toMatch(
      /secret|environment|logs|service-1/,
    );
  });
  it('reports agent availability without inventing a stopped process or zero usage', async () => {
    connected.mockReturnValue(false);
    expect((await metrics.read(7, { ids: ['service-1'] }))[0]).toMatchObject({
      availability: 'agent-offline',
      running: null,
      cpuPercent: null,
    });
    expect(status).not.toHaveBeenCalled();
    connected.mockReturnValue(true);
    status.mockRejectedValue(new Error('unavailable'));
    expect((await metrics.read(7, { ids: ['service-1'] }))[0]).toMatchObject({
      availability: 'unavailable',
      running: null,
      memoryBytes: null,
    });
  });
  it.each([
    {},
    { ids: [] },
    { ids: ['a', 'a'] },
    { ids: ['../foreign'] },
    { ids: Array.from({ length: 13 }, (_, i) => String(i)) },
    { ids: ['a'], ownerId: 8 },
  ])('rejects invalid or unbounded metric requests: %j', async (body) => {
    await expect(metrics.read(7, body)).rejects.toThrow(
      'INVALID_SERVICE_METRICS_REQUEST',
    );
    expect(findMany).not.toHaveBeenCalled();
  });
  it('bounds active agent requests and returns unknown readings after the response deadline', async () => {
    jest.useFakeTimers();
    const ids = Array.from({ length: 12 }, (_, index) => 'service-' + index);
    findMany.mockResolvedValue(ids.map((id) => record(id)));
    status.mockImplementation(() => new Promise(() => {}));
    const result = metrics.read(7, { ids });
    await jest.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenCalledTimes(6);
    await jest.advanceTimersByTimeAsync(5001);
    const rows = await result;
    expect(rows).toHaveLength(12);
    expect(
      rows.every(
        (row) => row.availability === 'unavailable' && row.memoryBytes === null,
      ),
    ).toBe(true);
  });
  it('sanitizes invalid metric values while preserving measured zero', () => {
    expect(
      cardMetrics('service', {
        running: false,
        memoryBytes: 0,
        cpuPercent: -1,
        diskBytes: Infinity,
      }),
    ).toMatchObject({
      running: false,
      memoryBytes: 0,
      cpuPercent: null,
      diskBytes: null,
    });
    expect(cardMetrics('service', { memoryBytes: 0 })).toMatchObject({
      availability: 'unavailable',
      running: null,
      memoryBytes: null,
    });
  });
  it('retains the sampler timestamp and removes expired CPU and memory readings', () => {
    const sampledAt = new Date(Date.now() - 20000).toISOString();
    expect(cardMetrics('service', { running: true, cpuPercent: 10, memoryBytes: 100, diskBytes: 200, sampledAt, metricsFresh: true })).toMatchObject({ cpuPercent: null, memoryBytes: null, diskBytes: 200, measuredAt: sampledAt });
    expect(cardMetrics('service', { running: true, cpuPercent: 0, memoryBytes: 0, metricsFresh: false })).toMatchObject({ cpuPercent: null, memoryBytes: null });
  });
});
