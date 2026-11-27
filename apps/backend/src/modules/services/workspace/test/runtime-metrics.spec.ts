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
});
