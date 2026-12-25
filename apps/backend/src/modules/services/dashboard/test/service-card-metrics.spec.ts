import type { PrismaService } from '@/prisma/prisma.service';
import { Logger } from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import type { WorkspaceTimingObserver } from '../../workspace/workspace-timing';
import type { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import {
  cardMetrics,
  ServiceCardMetricsService,
} from '../service-card-metrics.service';

describe('Batched service card telemetry', () => {
  it('timestamps both stopped and running process observations independently of resource samples and uptime', () => {
    const observed = new Date().toISOString();
    for (const running of [true, false]) {
      const value = cardMetrics('service', {
        running,
        measuredAt: observed,
        sampledAt: new Date(Date.now() - 60000).toISOString(),
        metricsFresh: false,
        memoryBytes: 1024,
      });
      expect(value).toMatchObject({
        running,
        observedAt: observed,
        memoryBytes: null,
        startedAt: null,
      });
    }
    expect(
      cardMetrics('service', {
        running: false,
        measuredAt: new Date(Date.now() + 60000).toISOString(),
      }).observedAt,
    ).toBeNull();
  });
  it('exposes only a confirmed current running start time', () => {
    const observed = new Date().toISOString(),
      started = new Date(Date.now() - 7200000).toISOString();
    expect(
      cardMetrics('service', {
        running: true,
        startedAt: started,
        measuredAt: observed,
      }),
    ).toMatchObject({ startedAt: started, observedAt: observed });
    for (const value of [
      { running: false, startedAt: started, measuredAt: observed },
      { running: true, startedAt: 'invalid', measuredAt: observed },
      {
        running: true,
        startedAt: new Date(Date.now() + 60000).toISOString(),
        measuredAt: observed,
      },
    ]) {
      expect(cardMetrics('service', value).startedAt).toBeNull();
    }
  });
  const findMany = jest.fn(),
    findUnique = jest.fn(),
    memberFindUnique = jest.fn(),
    status = jest.fn(),
    connected = jest.fn(),
    session = jest.fn(),
    capabilities = jest.fn();
  const presentation = jest.fn();
  let invalidate!: (id: string) => void;
  let metrics: ServiceCardMetricsService;
  const record = (id = 'service-1') => ({
    id,
    nodeId: 'node-1',
    installStatus: 'INSTALLED',
  });
  beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([record()]);
    findUnique.mockResolvedValue({ userId: 7 });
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
    presentation.mockResolvedValue({
      state: 'online',
      online: 3,
      max: 20,
      measuredAt: new Date().toISOString(),
    });
    metrics = new ServiceCardMetricsService(
      {
        service: { findMany, findUnique },
        serviceMember: { findUnique: memberFindUnique },
      } as unknown as PrismaService,
      {
        metrics: status,
        readRuntime: presentation,
        onInvalidated: (listener: (id: string) => void) => {
          invalidate = listener;
          return () => {};
        },
      } as unknown as ServiceWorkspaceBroker,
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
    const calls = findMany.mock.calls as unknown as Array<
      [{ where: { id: { in: string[] }; OR: unknown[] } }]
    >;
    expect(calls[0][0].where.id).toEqual({ in: ['service-1'] });
    expect(calls[0][0].where.OR).toContainEqual({ userId: 7 });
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
  it('keeps view-only members on basic status and never reads optional players or artwork', async () => {
    findUnique.mockResolvedValue({ userId: 1 });
    memberFindUnique.mockResolvedValue({
      permissions: ['service:view'],
      user: { isActive: true },
    });
    findMany.mockResolvedValue([
      {
        ...record(),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      },
    ]);
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    const [result] = await metrics.read(7, { ids: ['service-1'] });
    expect(result).toMatchObject({
      running: true,
      availability: 'available',
      memoryBytes: null,
      cpuPercent: null,
      diskBytes: null,
      measuredAt: null,
      startedAt: null,
      activeOperation: null,
      minecraft: { players: null, icon: null },
    });
    expect(presentation).not.toHaveBeenCalled();
  });
  it('rechecks granular grants after pending telemetry and redacts an existing cached snapshot', async () => {
    findUnique.mockResolvedValue({ userId: 1 });
    const granted = {
      permissions: ['service:view', 'service:resources:view'],
      user: { isActive: true },
    };
    memberFindUnique.mockResolvedValue(granted);
    const first = await metrics.read(7, { ids: ['service-1'] });
    expect(first[0].memoryBytes).toBe(0);
    memberFindUnique.mockResolvedValueOnce(granted).mockResolvedValue({
      permissions: ['service:view'],
      user: { isActive: true },
    });
    const [restricted] = await metrics.read(7, { ids: ['service-1'] });
    expect(restricted).toMatchObject({
      running: true,
      memoryBytes: null,
      diskBytes: null,
    });
    expect(status).toHaveBeenCalledTimes(1);
  });
  it('invalidates the metrics cache when the agent session changes', async () => {
    await metrics.read(7, { ids: ['service-1'] });
    session.mockReturnValue('session-2');
    await metrics.read(7, { ids: ['service-1'] });
    expect(status).toHaveBeenCalledTimes(2);
  });
  it('refreshes the process observation before the next 15-second client poll', async () => {
    jest.useFakeTimers();
    status.mockImplementation(() =>
      Promise.resolve({
        running: true,
        memoryBytes: 1,
        measuredAt: new Date().toISOString(),
      }),
    );
    const initial = (await metrics.read(7, { ids: ['service-1'] }))[0];
    await jest.advanceTimersByTimeAsync(12001);
    const next = (await metrics.read(7, { ids: ['service-1'] }))[0];
    expect(status).toHaveBeenCalledTimes(2);
    expect(Date.parse(next.observedAt!)).toBeGreaterThan(
      Date.parse(initial.observedAt!),
    );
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
    expect((await metrics.read(7, { ids: ['service-1'] }))[0]).toMatchObject({
      ...first[0],
      memoryBytes: null,
      cpuPercent: null,
    });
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
    expect(
      cardMetrics('service', {
        running: true,
        cpuPercent: 10,
        memoryBytes: 100,
        diskBytes: 200,
        sampledAt,
        metricsFresh: true,
      }),
    ).toMatchObject({
      cpuPercent: null,
      memoryBytes: null,
      diskBytes: 200,
      measuredAt: sampledAt,
    });
    expect(
      cardMetrics('service', {
        running: true,
        cpuPercent: 0,
        memoryBytes: 0,
        metricsFresh: false,
      }),
    ).toMatchObject({ cpuPercent: null, memoryBytes: null });
  });
  it('includes players for Minecraft only and gets active operation state on each ownership check', async () => {
    findMany.mockResolvedValue([
      {
        ...record(),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
        jobs: [
          { id: 'start', type: 'START', status: 'RUNNING', agentCommands: [] },
        ],
      },
    ]);
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    const row = (await metrics.read(7, { ids: ['service-1'] }))[0];
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(
      (await metrics.read(7, { ids: ['service-1'] }))[0].minecraft?.players,
    ).toMatchObject({ online: 3, max: 20 });
    expect(row.activeOperation).toMatchObject({
      type: 'START',
      status: 'RUNNING',
      outcomeUnknown: false,
    });
    expect(presentation).toHaveBeenCalledWith(
      7,
      'service-1',
      'minecraft.status.read',
      false,
      expect.any(Function),
    );
    findMany.mockResolvedValue([
      {
        ...record(),
        jobs: [
          {
            id: 'stop',
            type: 'STOP',
            status: 'RUNNING',
            agentCommands: [{ status: 'UNKNOWN' }],
          },
        ],
      },
    ]);
    const second = (await metrics.read(7, { ids: ['service-1'] }))[0];
    expect(second.activeOperation).toMatchObject({
      type: 'STOP',
      outcomeUnknown: true,
    });
    expect(status).toHaveBeenCalledTimes(1);
  });
  it('keeps resource metrics available when optional Minecraft reads stall', async () => {
    jest.useFakeTimers();
    findMany.mockResolvedValue([
      {
        ...record(),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      },
    ]);
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    presentation.mockImplementation(() => new Promise(() => {}));
    const pending = metrics.read(7, { ids: ['service-1'] });
    await jest.advanceTimersByTimeAsync(0);
    expect((await pending)[0]).toMatchObject({
      availability: 'available',
      memoryBytes: 0,
      minecraft: { players: null, icon: null },
    });
    expect(presentation).toHaveBeenCalledTimes(1);
  });
  it('returns cold Minecraft cards after telemetry while players and artwork load independently', async () => {
    jest.useFakeTimers();
    findMany.mockResolvedValue([
      {
        ...record(),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      },
    ]);
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    status.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ running: true, memoryBytes: 123 }), 300),
        ),
    );
    presentation.mockImplementation(
      (_owner: number, _id: string, operation: string) =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                state: 'online',
                online: 3,
                max: 20,
                measuredAt: new Date().toISOString(),
              }),
            operation === 'minecraft.status.read' ? 900 : 700,
          ),
        ),
    );
    let completed = false;
    const pending = metrics.read(7, { ids: ['service-1'] }).then((rows) => {
      completed = true;
      return rows;
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(status).toHaveBeenCalledTimes(1);
    expect(presentation).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(299);
    expect(completed).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(completed).toBe(true);
    expect((await pending)[0]).toMatchObject({
      memoryBytes: 123,
      minecraft: { players: null, refreshing: true },
    });
    await jest.advanceTimersByTimeAsync(600);
    expect(
      (await metrics.read(7, { ids: ['service-1'] }))[0].minecraft?.players,
    ).toMatchObject({ online: 3, max: 20 });
  });
  it('does not renew cached CPU and memory when the process observation is still recent', async () => {
    jest.useFakeTimers();
    status.mockResolvedValue({
      running: true,
      memoryBytes: 123,
      cpuPercent: 5,
      measuredAt: new Date().toISOString(),
      sampledAt: new Date(Date.now() - 14000).toISOString(),
    });
    await metrics.read(7, { ids: ['service-1'] });
    await jest.advanceTimersByTimeAsync(2000);
    expect((await metrics.read(7, { ids: ['service-1'] }))[0]).toMatchObject({
      running: true,
      memoryBytes: null,
      cpuPercent: null,
    });
    expect(status).toHaveBeenCalledTimes(1);
  });
  it('does not publish an in-flight snapshot after a service invalidation', async () => {
    jest.useFakeTimers();
    let finish!: (value: Record<string, unknown>) => void;
    status.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = metrics.read(7, { ids: ['service-1'] });
    await jest.advanceTimersByTimeAsync(0);
    invalidate('service-1');
    finish({
      running: true,
      memoryBytes: 123,
      measuredAt: new Date().toISOString(),
    });
    expect((await pending)[0].availability).toBe('unavailable');
    status.mockResolvedValueOnce({
      running: false,
      memoryBytes: 0,
      measuredAt: new Date().toISOString(),
    });
    expect((await metrics.read(7, { ids: ['service-1'] }))[0].running).toBe(
      false,
    );
    expect(status).toHaveBeenCalledTimes(2);
  });
  it('prioritizes queued telemetry ahead of optional presentation reads without exceeding six active requests', async () => {
    jest.useFakeTimers();
    const ids = Array.from({ length: 12 }, (_, index) => `service-${index}`);
    findMany.mockResolvedValue(
      ids.map((id) => ({
        ...record(id),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      })),
    );
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    let resources!: (value: Record<string, unknown>) => void;
    let optional!: (value: Record<string, unknown>) => void;
    const resourcesRead = new Promise<Record<string, unknown>>((resolve) => {
      resources = resolve;
    });
    const optionalRead = new Promise<Record<string, unknown>>((resolve) => {
      optional = resolve;
    });
    status.mockReturnValue(resourcesRead);
    presentation.mockReturnValue(optionalRead);
    const pending = metrics.read(7, { ids });
    await jest.advanceTimersByTimeAsync(0);
    expect(status.mock.calls.length + presentation.mock.calls.length).toBe(6);
    optional({});
    await jest.advanceTimersByTimeAsync(0);
    expect(status.mock.calls.length).toBe(6);
    resources({ running: false, memoryBytes: 0 });
    await jest.advanceTimersByTimeAsync(0);
    expect(await pending).toHaveLength(12);
  });
  it('distinguishes optional queue waits from resource latency in a cold dashboard read', async () => {
    jest.useFakeTimers();
    jest.spyOn(performance, 'now').mockImplementation(() => Date.now());
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    findMany.mockResolvedValue([
      {
        ...record(),
        egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      },
    ]);
    capabilities.mockReturnValue([
      'service.workspace.v1',
      'service.minecraft.tools.v1',
    ]);
    status.mockImplementation(
      (_owner: number, _id: string, observe: WorkspaceTimingObserver) =>
        new Promise((resolve) => {
          setTimeout(() => {
            observe('agentRoundTrip', 950);
            resolve({ running: true, memoryBytes: 123 });
          }, 1050);
        }),
    );
    presentation.mockImplementation(
      (
        _owner: number,
        _id: string,
        operation: string,
        _admin: boolean,
        observe: WorkspaceTimingObserver,
      ) =>
        new Promise((resolve) => {
          const duration = operation === 'minecraft.status.read' ? 700 : 200;
          setTimeout(() => {
            observe('agentRoundTrip', duration);
            resolve(
              operation === 'minecraft.status.read'
                ? {
                    state: 'online',
                    online: 0,
                    max: 20,
                    measuredAt: new Date().toISOString(),
                  }
                : {},
            );
          }, duration);
        }),
    );
    const request = metrics.read(7, { ids: ['service-1'] });
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(1051);
    expect((await request)[0].availability).toBe('available');
    const entry = JSON.parse(String(warn.mock.calls[0][0])) as Record<
      string,
      unknown
    >;
    expect(entry).toMatchObject({
      resourceQueueMaxMs: 0,
      optionalQueueMaxMs: 700,
      resourcesAgentMaxMs: 950,
      minecraftStatusAgentMaxMs: 700,
      minecraftIconAgentMaxMs: 200,
      deadlines: 0,
    });
  });
});
