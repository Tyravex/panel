import type { PrismaService } from '@/prisma/prisma.service';
import type { NodesService } from '@/modules/nodes/nodes.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import type { ProjectFilesStore } from '../files/project-files.store';
import { AgentProjectFilesService } from '../files/agent-project-files.service';
import {
  filesDescriptor,
  emptyFilesManifest,
} from '../files/project-files.manifest';
import { createHash } from 'node:crypto';

describe('Session-bound project delivery', () => {
  const content = Buffer.from('owned source');
  const sha256 = createHash('sha256').update(content).digest('hex');
  const manifest = {
    revision: '12345678-1234-1234-1234-123456789abc',
    files: [{ path: 'index.js', size: content.length, sha256 }],
  };
  const tx = {
    $queryRaw: jest.fn(),
    agentCommand: {
      findUnique: jest.fn<
        Promise<{
          [key: string]: unknown;
          operation: string;
          job: {
            [key: string]: unknown;
            type: string;
            installConfig: {
              formatVersion: number;
              nodeId: string;
              egg: { id: string };
              project: ReturnType<typeof filesDescriptor>;
            };
          };
        }>,
        []
      >(),
    },
    service: { findUnique: jest.fn() },
  };
  const nodes = { authenticateNode: jest.fn() };
  const agent = { isCurrentNodeSession: jest.fn() };
  const store = { read: jest.fn() };
  const service = new AgentProjectFilesService(
    {
      $transaction: (run: (db: typeof tx) => unknown) => run(tx),
    } as unknown as PrismaService,
    nodes as unknown as NodesService,
    agent as unknown as AgentWebSocketLifecycle,
    store as unknown as ProjectFilesStore,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    nodes.authenticateNode.mockResolvedValue(true);
    agent.isCurrentNodeSession.mockReturnValue(true);
    store.read.mockResolvedValue(content);
    tx.agentCommand.findUnique.mockResolvedValue({
      nodeId: 'node-1',
      sessionId: 'session-1',
      operation: 'service.install',
      status: 'ACCEPTED',
      serviceId: 'service-1',
      job: {
        type: 'INSTALL',
        status: 'RUNNING',
        serviceId: 'service-1',
        createdAt: new Date('2026-11-16T11:00:00Z'),
        installConfig: {
          formatVersion: 2,
          nodeId: 'node-1',
          egg: { id: 'egg-1' },
          project: filesDescriptor(manifest),
        },
      },
    });
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      nodeId: 'node-1',
      eggId: 'egg-1',
      eggConfiguration: {
        sourceType: 'FILES',
        filesManifest: manifest,
        updatedAt: new Date('2026-11-16T10:00:00Z'),
      },
    });
  });
  it('delivers only the immutable bundle bound to the active command and current session', async () => {
    const result = await service.deliver(
      'node-1',
      'test-token',
      'command-1',
      'session-1',
    );
    expect(result).toEqual({
      bundleId: manifest.revision,
      sha256: filesDescriptor(manifest).sha256,
      files: [
        { ...manifest.files[0], contentBase64: content.toString('base64') },
      ],
    });
    expect(tx.$queryRaw).toHaveBeenCalled();
  });
  it('delivers an authenticated empty bundle for environment-only installation', async () => {
    const command = await tx.agentCommand.findUnique();
    command.job.installConfig.project = filesDescriptor(emptyFilesManifest());
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      nodeId: 'node-1',
      eggId: 'egg-1',
      eggConfiguration: {
        sourceType: 'FILES',
        filesManifest: null,
        updatedAt: new Date('2026-11-16T10:00:00Z'),
      },
    });
    expect(
      await service.deliver('node-1', 'test-token', 'command-1', 'session-1'),
    ).toEqual({
      bundleId: emptyFilesManifest().revision,
      sha256: filesDescriptor(emptyFilesManifest()).sha256,
      files: [],
    });
    expect(store.read).not.toHaveBeenCalled();
  });
  it.each([
    ['START', 'service.start'],
    ['RESTART', 'service.restart'],
  ])(
    'binds file delivery to an active %s snapshot',
    async (type, operation) => {
      const command = await tx.agentCommand.findUnique();
      command.operation = operation;
      command.job.type = type;
      expect(
        (
          await service.deliver(
            'node-1',
            'test-token',
            'command-1',
            'session-1',
          )
        ).files,
      ).toHaveLength(1);
      command.operation = 'service.stop';
      await expect(
        service.deliver('node-1', 'test-token', 'command-1', 'session-1'),
      ).rejects.toThrow();
    },
  );
  it('does not read files for a revoked session or invalid node token', async () => {
    agent.isCurrentNodeSession.mockReturnValue(false);
    await expect(
      service.deliver('node-1', 'test-token', 'command-1', 'session-1'),
    ).rejects.toThrow();
    expect(store.read).not.toHaveBeenCalled();
  });
  it('refuses delivery after node assignment or file revision changes', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      nodeId: 'node-2',
      eggId: 'egg-1',
      eggConfiguration: { sourceType: 'FILES', filesManifest: manifest },
    });
    await expect(
      service.deliver('node-1', 'test-token', 'command-1', 'session-1'),
    ).rejects.toThrow();
    expect(store.read).not.toHaveBeenCalled();
  });
});
