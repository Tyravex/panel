import type { PrismaService } from '@/prisma/prisma.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { adaptRepositoryEgg } from '@/modules/eggs/catalog/egg-repository.adapter';
import discord from '@/modules/eggs/test/fixtures/catalog-v1/discord-nodejs.json';
import hytale from '@/modules/eggs/test/fixtures/catalog-v2/hytale.json';
import rust from '@/modules/eggs/test/fixtures/catalog-v2/rust.json';
import assaultcube from '@/modules/eggs/test/fixtures/catalog-v2/assaultcube.json';
import type { ServiceEnvironmentService } from '../configuration/service-environment.service';
import { ServiceCompatibilityService } from '../configuration/service-compatibility.service';
import type { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';

describe('Service readiness connection and capability blockers', () => {
  const previousFlag = process.env.SERVICE_AGENT_COMMANDS_ENABLED;
  const prisma = {
    service: { findUnique: jest.fn() },
    serviceGameAuthorization: { findMany: jest.fn() },
  };
  const environment = { metadata: jest.fn() };
  const agent = { isNodeConnected: jest.fn(), getNodeCapabilities: jest.fn() };
  const capabilities = [
    'service.install.v2',
    'service.environment.secure.v1',
    'service.disk-monitor.v1',
    'service.environment-only.v1',
  ];
  const fixture = () => ({
    userId: 1,
    nodeId: 'node-1',
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
    egg: {
      manifest: adaptRepositoryEgg(structuredClone(discord)),
      isEnabled: true,
      approvalStatus: 'APPROVED',
      repository: { status: 'ENABLED' },
    },
    eggConfiguration: {
      sourceType: 'GIT',
      profileId: 'discordjs',
      runtimeVersion: '22',
      projectCommit: 'a'.repeat(40),
    },
  });
  const service = new ServiceCompatibilityService(
    prisma as unknown as PrismaService,
    environment as unknown as ServiceEnvironmentService,
    agent as unknown as AgentWebSocketLifecycle,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.SERVICE_AGENT_COMMANDS_ENABLED = 'true';
    prisma.service.findUnique.mockResolvedValue(fixture());
    environment.metadata.mockResolvedValue({ missing: [] });
    agent.isNodeConnected.mockReturnValue(true);
    agent.getNodeCapabilities.mockReturnValue(capabilities);
  });
  afterAll(() => {
    if (previousFlag === undefined)
      delete process.env.SERVICE_AGENT_COMMANDS_ENABLED;
    else process.env.SERVICE_AGENT_COMMANDS_ENABLED = previousFlag;
  });
  it('requires explicit Staging capability without blocking the existing stable profile', async () => {
    const row = fixture();
    const manifest = adaptRepositoryEgg(rust);
    const selected = {
      ...row,
      memoryMb: 12288,
      diskMb: 25600,
      egg: { ...row.egg, key: manifest.id, manifest },
      eggConfiguration: {
        ...row.eggConfiguration,
        profileId: 'staging',
        runtimeVersion: null,
        sourceType: 'FILES',
        projectCommit: null,
      },
      node: { connectionHost: 'localhost' },
      portAllocation: { nodeId: 'node-1', protocol: 'udp', hostPort: 32950 },
      portReservations: [
        { nodeId: 'node-1', protocol: 'udp', hostPort: 32951, label: 'query' },
      ],
    };
    prisma.service.findUnique.mockResolvedValue(selected);
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.steamcmd.rust.v1',
    ]);
    expect((await service.get('service-1')).blockers).toContain(
      'AGENT_STEAM_UNAVAILABLE',
    );
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.steamcmd.rust.v1',
      'service.steamcmd.rust.staging.v1',
    ]);
    expect((await service.get('service-1')).blockers).not.toContain(
      'AGENT_STEAM_UNAVAILABLE',
    );
    selected.eggConfiguration.profileId = 'standard';
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.steamcmd.rust.v1',
    ]);
    expect((await service.get('service-1')).blockers).not.toContain(
      'AGENT_STEAM_UNAVAILABLE',
    );
  });
  it('reports offline without inventing missing installer capabilities or reading stale capabilities', async () => {
    agent.isNodeConnected.mockReturnValue(false);
    expect((await service.get('service-1')).blockers).toEqual(['NODE_OFFLINE']);
    expect(agent.getNodeCapabilities).not.toHaveBeenCalled();
  });
  it('requires the archive capability but no Git/file-source capability for a fully allocated native game', async () => {
    const row = fixture();
    const manifest = adaptRepositoryEgg(assaultcube);
    prisma.service.findUnique.mockResolvedValue({
      ...row,
      egg: { ...row.egg, key: manifest.id, manifest },
      eggConfiguration: {
        ...row.eggConfiguration,
        profileId: null,
        runtimeVersion: null,
        sourceType: 'FILES',
        projectCommit: null,
      },
      node: { connectionHost: 'localhost' },
      portAllocation: { nodeId: 'node-1', protocol: 'udp', hostPort: 32170 },
      portReservations: [
        { nodeId: 'node-1', protocol: 'udp', hostPort: 32171, label: 'query' },
      ],
    });
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.native-archive.assaultcube.v1',
    ]);
    expect((await service.get('service-1')).blockers).toEqual([]);
    agent.getNodeCapabilities.mockReturnValue(capabilities);
    expect((await service.get('service-1')).blockers).toEqual([
      'AGENT_INSTALL_EXECUTION_UNAVAILABLE',
    ]);
  });
  it('reports a missing assignment instead of an offline unassigned node', async () => {
    prisma.service.findUnique.mockResolvedValue({ ...fixture(), nodeId: null });
    expect((await service.get('service-1')).blockers).toEqual([
      'NODE_REQUIRED',
    ]);
  });
  it('still blocks a connected Agent that lacks the required installer', async () => {
    agent.getNodeCapabilities.mockReturnValue([]);
    expect((await service.get('service-1')).blockers).toEqual([
      'AGENT_INSTALL_EXECUTION_UNAVAILABLE',
    ]);
  });
  it('keeps the missing Git source blocker after the Agent connects', async () => {
    prisma.service.findUnique.mockResolvedValue({
      ...fixture(),
      eggConfiguration: { sourceType: 'GIT' },
    });
    expect((await service.get('service-1')).blockers).toEqual([
      'PUBLIC_GIT_PROJECT_REQUIRED',
    ]);
  });
  it('uses Hytale account authorization instead of requiring a Git repository or uploaded project', async () => {
    const base = fixture();
    prisma.service.findUnique.mockResolvedValue({
      ...base,
      memoryMb: 4096,
      diskMb: 16384,
      egg: {
        ...base.egg,
        manifest: adaptRepositoryEgg(JSON.parse(JSON.stringify(hytale))),
      },
      eggConfiguration: { sourceType: 'FILES' },
    });
    prisma.serviceGameAuthorization.findMany.mockResolvedValue([]);
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.hytale.v1',
    ]);
    const result = await service.get('service-1');
    expect(result.blockers).toContain('HYTALE_DOWNLOAD_AUTH_REQUIRED');
    expect(result.blockers).toContain('HYTALE_SERVER_AUTH_REQUIRED');
    expect(result.blockers).not.toContain('PUBLIC_GIT_PROJECT_REQUIRED');
    expect(result.blockers).not.toContain('AGENT_FILE_SOURCE_UNAVAILABLE');
    expect(result.startBlockers).not.toContain('PROJECT_FILES_REQUIRED');
  });
  it('checks pnpm support only after a connection is established', async () => {
    const input = fixture();
    input.egg.manifest.catalog!.install.packageManager = 'pnpm';
    prisma.service.findUnique.mockResolvedValue(input);
    agent.isNodeConnected.mockReturnValue(false);
    expect((await service.get('service-1')).blockers).toEqual(['NODE_OFFLINE']);
    agent.isNodeConnected.mockReturnValue(true);
    expect((await service.get('service-1')).blockers).toEqual([
      'AGENT_PACKAGE_MANAGER_UNAVAILABLE',
    ]);
  });
  it('allows an empty environment installation but blocks starting without project files', async () => {
    prisma.service.findUnique.mockResolvedValue({
      ...fixture(),
      eggConfiguration: { sourceType: 'FILES', filesManifest: null },
    });
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.project-files.v1',
    ]);
    expect(await service.get('service-1')).toEqual(
      expect.objectContaining({
        ready: true,
        blockers: [],
        startReady: false,
        startBlockers: ['PROJECT_FILES_REQUIRED'],
      }),
    );
  });
  it('allows a connected compatible Agent when the remaining configuration is complete', async () => {
    expect((await service.get('service-1')).ready).toBe(true);
  });
  it('checks installed startup readiness without fetching console logs or resource usage', async () => {
    prisma.service.findUnique.mockResolvedValue({
      ...fixture(),
      installStatus: 'INSTALLED',
    });
    agent.getNodeCapabilities.mockReturnValue([
      ...capabilities,
      'service.workspace.v1',
    ]);
    const workspace = {
      preflight: jest
        .fn()
        .mockResolvedValue({ startBlockers: ['PROJECT_FILES_REQUIRED'] }),
      status: jest.fn(),
      metrics: jest.fn(),
    };
    const installed = new ServiceCompatibilityService(
      prisma as unknown as PrismaService,
      environment as unknown as ServiceEnvironmentService,
      agent as unknown as AgentWebSocketLifecycle,
      undefined,
      workspace as unknown as ServiceWorkspaceBroker,
    );
    expect((await installed.get('service-1')).startBlockers).toEqual([
      'PROJECT_FILES_REQUIRED',
    ]);
    expect(workspace.preflight).toHaveBeenCalledWith(1, 'service-1');
    expect(workspace.status).not.toHaveBeenCalled();
    expect(workspace.metrics).not.toHaveBeenCalled();
  });
});
