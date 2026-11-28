import { ServiceWorkspaceBroker } from '../service-workspace.broker';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NodesService } from '@/modules/nodes/nodes.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

describe('Workspace resource telemetry negotiation', () => {
  const findFirst = jest.fn();
  const getNodeSessionId = jest.fn();
  const getNodeCapabilities = jest.fn();
  let broker: ServiceWorkspaceBroker;
  let execute: jest.SpyInstance<
    ReturnType<ServiceWorkspaceBroker['execute']>,
    Parameters<ServiceWorkspaceBroker['execute']>
  >;
  beforeEach(() => {
    jest.resetAllMocks();
    findFirst.mockResolvedValue({
      nodeId: 'node-1',
      installStatus: 'INSTALLED',
    });
    getNodeSessionId.mockReturnValue('session-1');
    getNodeCapabilities.mockReturnValue([
      'service.workspace.v1',
      'service.metrics.v1',
    ]);
    broker = new ServiceWorkspaceBroker(
      { service: { findFirst } } as unknown as PrismaService,
      {} as NodesService,
      {
        getNodeSessionId,
        getNodeCapabilities,
      } as unknown as AgentWebSocketLifecycle,
    );
    execute = jest
      .spyOn(broker, 'execute')
      .mockResolvedValue({ running: true, memoryBytes: 42 });
  });
  afterEach(() => {
    broker.onModuleDestroy();
    jest.restoreAllMocks();
  });
  it('uses lightweight metrics only when advertised and keeps the console status cache separate', async () => {
    await broker.metrics(7, 'service-1');
    await broker.status(7, 'service-1');
    expect(execute.mock.calls.map((call) => call[2])).toEqual([
      'runtime.metrics',
      'runtime.status',
    ]);
    await broker.metrics(7, 'service-1');
    expect(execute).toHaveBeenCalledTimes(2);
    expect(findFirst).toHaveBeenCalledTimes(3);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'service-1', userId: 7 } }),
    );
  });
  it('keeps older agents working and never shares telemetry across ownership or session changes', async () => {
    getNodeCapabilities.mockReturnValue(['service.workspace.v1']);
    await broker.metrics(7, 'service-1');
    expect(execute.mock.calls[0][2]).toBe('runtime.status');
    getNodeSessionId.mockReturnValue('session-2');
    await broker.metrics(7, 'service-1');
    expect(execute).toHaveBeenCalledTimes(2);
    findFirst.mockResolvedValue(null);
    await expect(broker.metrics(8, 'service-1')).rejects.toThrow('not found');
    expect(execute).toHaveBeenCalledTimes(2);
  });
  it('rejects direct lightweight reads before journaling when the agent lacks the capability', async () => {
    const create = jest.fn();
    const sendWorkspaceRequest = jest.fn();
    const tx = {
      $queryRaw: jest.fn(),
      service: {
        findUnique: jest.fn().mockResolvedValue({
          userId: 7,
          nodeId: 'node-1',
          installStatus: 'INSTALLED',
        }),
      },
      serviceWorkspaceOperation: { create },
    };
    const direct = new ServiceWorkspaceBroker(
      {
        $transaction: (run: (tx: unknown) => unknown) => run(tx),
      } as unknown as PrismaService,
      {} as NodesService,
      {
        getNodeSessionId,
        getNodeCapabilities,
        sendWorkspaceRequest,
      } as unknown as AgentWebSocketLifecycle,
    );
    getNodeCapabilities.mockReturnValue(['service.workspace.v1']);
    await expect(
      direct.execute(7, 'service-1', 'runtime.metrics'),
    ).rejects.toThrow('AGENT_METRICS_UNAVAILABLE');
    expect(create).not.toHaveBeenCalled();
    expect(sendWorkspaceRequest).not.toHaveBeenCalled();
    direct.onModuleDestroy();
  });
  it('negotiates separate reads and shares only identical in-flight operations', async () => {
    getNodeCapabilities.mockReturnValue([
      'service.workspace.v1',
      'service.metrics.v1',
      'service.runtime.reads.v2',
    ]);
    let finish!: (value: Record<string, unknown>) => void;
    execute.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = broker.readRuntime(7, 'service-1', 'runtime.logs');
    const duplicate = broker.readRuntime(7, 'service-1', 'runtime.logs');
    await Promise.resolve();
    expect(execute).toHaveBeenCalledTimes(1);
    finish({ logs: 'same-result' });
    expect((await first).logs).toBe('same-result');
    expect(await duplicate).toEqual({
      logs: 'same-result',
      diagnostics: { cached: true },
    });
    await broker.preflight(7, 'service-1');
    await broker.network(7, 'service-1');
    expect(execute.mock.calls.map((call) => call[2])).toEqual([
      'runtime.logs',
      'runtime.preflight',
      'runtime.network',
    ]);
    expect(findFirst).toHaveBeenCalledTimes(4);
  });
  it('expires completed reads and invalidates configuration revisions without skipping ownership checks', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
    await broker.metrics(7, 'service-1');
    now.mockReturnValue(7000);
    await broker.metrics(7, 'service-1');
    expect(execute).toHaveBeenCalledTimes(2);
    findFirst.mockResolvedValue({
      nodeId: 'node-1',
      installStatus: 'INSTALLED',
      updatedAt: new Date(1),
    });
    await broker.metrics(7, 'service-1');
    expect(execute).toHaveBeenCalledTimes(3);
    findFirst.mockResolvedValue(null);
    await expect(broker.metrics(7, 'service-1')).rejects.toThrow('not found');
    expect(execute).toHaveBeenCalledTimes(3);
  });
  it('evicts failed reads and falls back for older agents', async () => {
    execute.mockRejectedValueOnce(new Error('offline'));
    await expect(broker.preflight(7, 'service-1')).rejects.toThrow('offline');
    await broker.preflight(7, 'service-1');
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute.mock.calls[1][2]).toBe('runtime.status');
  });
  it.each(['runtime.logs', 'runtime.network', 'runtime.preflight'])(
    'rejects unsupported %s before journaling',
    async (operation) => {
      const create = jest.fn();
      const tx = {
        $queryRaw: jest.fn(),
        service: {
          findUnique: jest
            .fn()
            .mockResolvedValue({
              userId: 7,
              nodeId: 'node-1',
              installStatus: 'INSTALLED',
            }),
        },
        serviceWorkspaceOperation: { create },
      };
      const direct = new ServiceWorkspaceBroker(
        {
          $transaction: (run: (tx: unknown) => unknown) => run(tx),
        } as unknown as PrismaService,
        {} as NodesService,
        {
          getNodeSessionId,
          getNodeCapabilities,
        } as unknown as AgentWebSocketLifecycle,
      );
      await expect(direct.execute(7, 'service-1', operation)).rejects.toThrow(
        'AGENT_RUNTIME_READS_UNAVAILABLE',
      );
      expect(create).not.toHaveBeenCalled();
      direct.onModuleDestroy();
    },
  );
});
