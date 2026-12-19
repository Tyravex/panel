import { MinecraftExtensionsService } from '../minecraft-extensions.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceWorkspaceBroker } from '../../../workspace/service-workspace.broker';
import { ModrinthProvider } from '../modrinth.provider';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

describe('Minecraft extension plans and authorization', () => {
  let service: MinecraftExtensionsService;
  const execute = jest.fn(),
    readRuntime = jest.fn(),
    resolve = jest.fn(),
    search = jest.fn();
  const findFirst = jest.fn(),
    findUnique = jest.fn(),
    membership = jest.fn();
  const row = () => ({
    id: 's',
    name: 'Minecraft',
    userId: 7,
    nodeId: 'n',
    installStatus: 'INSTALLED',
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    egg: {
      key: 'tyravex.minecraft.java.fabric',
      manifest: { catalog: { install: { mode: 'minecraft' } } },
    },
    softwareConfiguration: {
      engine: 'fabric',
      gameVersion: '1.21.1',
      engineVersion: '0.16.0',
    },
    minecraftConfiguration: { version: '1.21.1' },
  });
  beforeEach(() => {
    jest.resetAllMocks();
    findUnique.mockResolvedValue({ userId: 7 });
    findFirst.mockResolvedValue(row());
    membership.mockResolvedValue(null);
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      installed: [],
      history: [],
      detectedEngine: 'fabric',
      detection: 'DETECTED',
      localFiles: [],
    });
    execute.mockResolvedValue({ installed: ['mods/test.jar'] });
    resolve.mockResolvedValue({
      files: [
        {
          projectId: 'test',
          versionId: 'v1',
          filename: 'test.jar',
          url: 'https://cdn.modrinth.com/data/p/test.jar',
          sha512: 'a'.repeat(128),
          size: 100,
          kind: 'mod',
        },
      ],
    });
    search.mockResolvedValue({ hits: [] });
    service = new MinecraftExtensionsService(
      {
        service: { findFirst, findUnique },
        serviceMember: { findUnique: membership },
      } as unknown as PrismaService,
      { execute, readRuntime } as unknown as ServiceWorkspaceBroker,
      { resolve, search } as unknown as ModrinthProvider,
      {
        isNodeConnected: () => true,
        getNodeCapabilities: () => [
          'service.minecraft.extensions.v1',
          'service.minecraft.extensions.v2',
        ],
      } as unknown as AgentWebSocketLifecycle,
    );
  });
  it('requires an active member with an explicit extension grant', async () => {
    await expect(service.prepare('s', 8, 'test')).rejects.toThrow(
      'Service not found',
    );
    membership.mockResolvedValue({
      permissions: ['service:view'],
      user: { isActive: true },
    });
    await expect(service.prepare('s', 8, 'test')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(execute).not.toHaveBeenCalled();
  });
  it('plans exact manual JAR management and consumes it before dispatch', async () => {
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      installed: [],
      history: [],
      detectedEngine: 'fabric',
      detection: 'DETECTED',
      localFiles: [
        {
          path: 'mods/manual.jar',
          filename: 'manual.jar',
          kind: 'mod',
          size: 12,
          enabled: true,
          managed: false,
        },
      ],
    });
    const plan = await service.manage('s', 7, 'DISABLE', 'mods/manual.jar');
    expect(plan).toMatchObject({
      action: 'DISABLE',
      target: 'mods/manual.jar',
      files: [],
      remove: [],
      backupRequired: true,
    });
    await service.apply('s', 7, plan.id, 'Minecraft');
    const dispatch = execute.mock.calls[0] as unknown[];
    expect(dispatch[3]).toMatchObject({
      tool: {
        extensionPlan: {
          action: 'DISABLE',
          target: 'mods/manual.jar',
          files: [],
        },
      },
    });
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).rejects.toThrow(
      'MC_EXTENSION_PLAN_EXPIRED',
    );
  });
  it('refuses management to a read-only collaborator before reading files', async () => {
    membership.mockResolvedValue({
      permissions: ['service:view', 'service:minecraft:extensions:view'],
      user: { isActive: true },
    });
    await expect(
      service.manage('s', 8, 'REMOVE', 'mods/manual.jar'),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
    expect(readRuntime).not.toHaveBeenCalled();
  });
  it('fails closed for legacy helper snapshots and mismatched installed engines', async () => {
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      installed: [],
      history: [],
    });
    await expect(service.prepare('s', 7, 'test')).rejects.toThrow(
      'MC_EXTENSION_AGENT_UPDATE_REQUIRED',
    );
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      installed: [],
      history: [],
      localFiles: [],
      detectedEngine: 'paper',
      detection: 'DETECTED',
    });
    await expect(service.search('s', 7, '')).rejects.toThrow(
      'MC_EXTENSION_ENGINE_MISMATCH',
    );
    expect(resolve).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });
  it('preserves disabled state when updating a managed project', async () => {
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      history: [],
      localFiles: [],
      detectedEngine: 'fabric',
      detection: 'DETECTED',
      installed: [
        {
          projectId: 'test',
          versionId: 'old',
          filename: 'old.jar',
          kind: 'mod',
          enabled: false,
        },
      ],
    });
    const plan = await service.prepare('s', 7, 'test', false, [], 'v1');
    expect(plan.files[0].enabled).toBe(false);
    expect(plan.remove).toEqual(['mods/old.jar.disabled']);
    expect(resolve).toHaveBeenCalledWith(
      'test',
      'fabric',
      '1.21.1',
      '0.16.0',
      'v1',
    );
  });
  it('refuses installed extensions, history and catalog searches to a basic viewer', async () => {
    membership.mockResolvedValue({
      permissions: ['service:view'],
      user: { isActive: true },
    });
    await expect(service.view('s', 8)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    await expect(service.search('s', 8, 'test')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(readRuntime).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });
  it('allows extension reads without permitting a plan or installation', async () => {
    membership.mockResolvedValue({
      permissions: ['service:view', 'service:minecraft:extensions:view'],
      user: { isActive: true },
    });
    await expect(service.view('s', 8)).resolves.toMatchObject({
      canManage: false,
    });
    await expect(service.search('s', 8, 'test')).resolves.toEqual({ hits: [] });
    await expect(service.prepare('s', 8, 'test')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(resolve).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
  it('requires the read prerequisite when preparing and applying an extension plan', async () => {
    membership.mockResolvedValue({
      permissions: ['service:view', 'service:minecraft:extensions'],
      user: { isActive: true },
    });
    await expect(service.prepare('s', 8, 'test')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    membership.mockResolvedValue({
      permissions: [
        'service:view',
        'service:minecraft:extensions:view',
        'service:minecraft:extensions',
      ],
      user: { isActive: true },
    });
    const plan = await service.prepare('s', 8, 'test');
    membership.mockResolvedValue({
      permissions: ['service:view', 'service:minecraft:extensions'],
      user: { isActive: true },
    });
    await expect(service.apply('s', 8, plan.id, 'Minecraft')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(execute).not.toHaveBeenCalled();
  });
  it('rechecks extension catalog read access after the remote request completes', async () => {
    const grant = {
      permissions: ['service:view', 'service:minecraft:extensions:view'],
      user: { isActive: true },
    };
    membership.mockResolvedValueOnce(grant).mockResolvedValue({
      ...grant,
      permissions: ['service:view'],
    });
    await expect(service.search('s', 8, 'test')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(search).toHaveBeenCalledTimes(1);
  });
  it('keeps global administrator grants separate from owner access', async () => {
    await expect(
      service.prepare('s', 7, 'test', true, [
        'service:read:any',
        'service:manage:any',
      ]),
    ).rejects.toThrow('MC_PERMISSION_REQUIRED');
    await expect(
      service.prepare('s', 7, 'test', true, [
        'service:minecraft:extensions:any',
      ]),
    ).resolves.toMatchObject({ backupRequired: true });
  });
  it('binds a plan to actor, service, configuration and a single dispatch', async () => {
    const plan = await service.prepare('s', 7, 'test');
    await expect(service.apply('s', 7, plan.id, 'wrong')).rejects.toThrow(
      'MC_CONFIRMATION_REQUIRED',
    );
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).resolves.toEqual({
      installed: ['mods/test.jar'],
    });
    const call = execute.mock.calls[0] as unknown as [
      number,
      string,
      string,
      { tool: { revision: string } },
      boolean,
    ];
    expect(call.slice(0, 3)).toEqual([7, 's', 'minecraft.extensions.apply']);
    expect(call[3].tool.revision).toBe('a'.repeat(64));
    expect(call[4]).toBe(false);
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).rejects.toThrow(
      'MC_EXTENSION_PLAN_EXPIRED',
    );
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it('does not retry unknown dispatches automatically', async () => {
    const plan = await service.prepare('s', 7, 'test');
    execute.mockRejectedValue(new Error('WORKSPACE_OUTCOME_UNKNOWN'));
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).rejects.toThrow(
      'WORKSPACE_OUTCOME_UNKNOWN',
    );
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).rejects.toThrow(
      'MC_EXTENSION_PLAN_EXPIRED',
    );
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it('refuses stale software configuration and avoids reinstalling current definitions', async () => {
    const plan = await service.prepare('s', 7, 'test');
    findFirst.mockResolvedValue({
      ...row(),
      softwareConfiguration: {
        engine: 'fabric',
        gameVersion: '1.20.1',
        engineVersion: '0.16.0',
      },
    });
    await expect(service.apply('s', 7, plan.id, 'Minecraft')).rejects.toThrow(
      'MC_EXTENSION_PLAN_EXPIRED',
    );
    findFirst.mockResolvedValue(row());
    readRuntime.mockResolvedValue({
      revision: 'a'.repeat(64),
      detectedEngine: 'fabric',
      detection: 'DETECTED',
      localFiles: [],
      installed: [
        {
          projectId: 'test',
          versionId: 'v1',
          filename: 'test.jar',
          url: 'https://cdn.modrinth.com/data/p/test.jar',
          sha512: 'a'.repeat(128),
          size: 100,
          kind: 'mod',
        },
      ],
      history: [],
    });
    await expect(service.prepare('s', 7, 'test')).rejects.toThrow(
      'MC_EXTENSION_UP_TO_DATE',
    );
  });
});
