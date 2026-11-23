import { ServiceCommandWorker } from '../service-command.worker';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AgentCommandsService } from '@/modules/nodes/transport/commands/agent-commands.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

describe('Service command coordinator', () => {
  const db = {
    $queryRaw: jest.fn(),
    job: { findMany: jest.fn(), updateMany: jest.fn() },
    service: { updateMany: jest.fn() },
    agentCommand: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const transport = {
    getConnectedNodeIds: jest.fn(),
    isNodeConnected: jest.fn(),
    getNodeCapabilities: jest.fn(),
    sendDurableCommand: jest.fn(),
  };
  const commands = { prepareInstall: jest.fn() };
  const worker = () =>
    new ServiceCommandWorker(
      db as unknown as PrismaService,
      commands as unknown as AgentCommandsService,
      transport as unknown as AgentWebSocketLifecycle,
    );
  beforeEach(() => {
    jest.resetAllMocks();
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) =>
      run(db),
    );
    db.job.findMany.mockResolvedValue([]);
    db.agentCommand.findMany.mockResolvedValue([]);
    db.agentCommand.findFirst.mockResolvedValue(null);
    transport.getConnectedNodeIds.mockReturnValue(['node-1']);
    transport.isNodeConnected.mockReturnValue(true);
    transport.getNodeCapabilities.mockReturnValue(['service.lifecycle.v1']);
  });
  it('persists one command identity and sends only one operation to each node at a time', async () => {
    const job = {
      id: 'job-1',
      serviceId: 'service-1',
      service: { nodeId: 'node-1' },
      type: 'STOP',
      installConfig: { nodeId: 'node-1' },
    };
    db.job.findMany.mockResolvedValue([job, { ...job, id: 'job-2' }]);
    db.agentCommand.upsert.mockResolvedValue({
      id: 'command-1',
      nodeId: 'node-1',
      serviceId: 'service-1',
      operation: 'service.stop',
    });
    transport.sendDurableCommand.mockResolvedValue(true);
    await worker().tick();
    expect(db.agentCommand.upsert).toHaveBeenCalledTimes(1);
    expect(transport.sendDurableCommand).toHaveBeenCalledWith('node-1', {
      commandId: 'command-1',
      serviceId: 'service-1',
      operation: 'service.stop',
      parameters: {},
    });
    expect(db.service.updateMany).not.toHaveBeenCalled();
  });
  it('projects installation completion only after a persisted Agent result', async () => {
    db.agentCommand.findMany.mockResolvedValue([
      {
        jobId: 'job-1',
        serviceId: 'service-1',
        nodeId: 'node-1',
        operation: 'service.install',
        status: 'COMPLETED',
      },
    ]);
    db.job.updateMany.mockResolvedValue({ count: 1 });
    await worker().tick();
    expect(db.service.updateMany).toHaveBeenCalledWith({
      where: { id: 'service-1', nodeId: 'node-1', installStatus: 'INSTALLING' },
      data: { installStatus: 'INSTALLED' },
    });
  });
  it('requires force-stop capability before claiming and sends an explicit force flag', async () => {
    db.job.findMany.mockResolvedValue([{ id: 'job-1', serviceId: 'service-1', service: { nodeId: 'node-1' }, type: 'STOP', installConfig: { nodeId: 'node-1', force: true } }]);
    await worker().tick();
    expect(db.agentCommand.upsert).not.toHaveBeenCalled();
    transport.getNodeCapabilities.mockReturnValue(['service.lifecycle.v1', 'service.kill.v1']);
    db.agentCommand.upsert.mockResolvedValue({ id: 'command-1', nodeId: 'node-1', serviceId: 'service-1', operation: 'service.stop' });
    await worker().tick();
    expect(transport.sendDurableCommand).toHaveBeenCalledWith('node-1', { commandId: 'command-1', serviceId: 'service-1', operation: 'service.stop', parameters: { force: true } });
  });
  it('does not claim or send a pnpm installation to an older Agent', async () => {
    transport.getNodeCapabilities.mockReturnValue(['service.install.v2', 'service.environment.secure.v1', 'service.disk-monitor.v1']);
    db.job.findMany.mockResolvedValue([{ id: 'job-1', serviceId: 'service-1', service: { nodeId: 'node-1' }, type: 'INSTALL', installConfig: {
      formatVersion: 2, nodeId: 'node-1', egg: { id: 'egg-1', key: 'nodejs', version: '1.2.0' }, runtime: { image: 'node:22' }, resources: { memoryMb: 512, cpuPercent: 100, diskMb: 2048 },
      catalog: { workingDirectory: '/app', install: { mode: 'nodejs', packageManager: 'pnpm' }, startup: { mode: 'node-file', entrypoint: 'dist/main.js' }, profileId: 'dynamica', runtimeVersion: '22' },
      project: { repositoryUrl: 'https://github.com/DynamicaBot/Dynamica-V2.git', reference: 'main', commit: 'a'.repeat(40), subdirectory: '.' }, diskPolicy: 'MONITORED_STOP', variables: [],
    } }]);
    await worker().tick();
    expect(db.job.updateMany).not.toHaveBeenCalled(); expect(commands.prepareInstall).not.toHaveBeenCalled(); expect(transport.sendDurableCommand).not.toHaveBeenCalled();
  });
  it('keeps uncertain outcomes active and excludes SENT/UNKNOWN commands from dispatch', async () => {
    db.agentCommand.findMany.mockResolvedValue([
      { jobId: 'job-1', status: 'UNKNOWN' },
    ]);
    await worker().tick();
    expect(db.job.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { errorMessage: 'AGENT_OUTCOME_UNKNOWN' },
      }),
    );
    expect(db.service.updateMany).not.toHaveBeenCalled();
    expect(transport.sendDurableCommand).not.toHaveBeenCalled();
    const query = db.job.findMany.mock.calls[0][0];
    expect(query.where.OR).toEqual([
      { agentCommands: { none: {} } },
      { agentCommands: { some: { status: 'PREPARED' } } },
    ]);
  });
});
