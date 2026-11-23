import type { PrismaService } from '@/prisma/prisma.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { adaptRepositoryEgg } from '@/modules/eggs/catalog/egg-repository.adapter';
import discord from '@/modules/eggs/test/fixtures/catalog-v1/discord-nodejs.json';
import type { ServiceEnvironmentService } from '../configuration/service-environment.service';
import { ServiceCompatibilityService } from '../configuration/service-compatibility.service';

describe('Service readiness connection and capability blockers', () => {
  const previousFlag = process.env.SERVICE_AGENT_COMMANDS_ENABLED;
  const prisma = { service: { findUnique: jest.fn() } };
  const environment = { metadata: jest.fn() };
  const agent = { isNodeConnected: jest.fn(), getNodeCapabilities: jest.fn() };
  const capabilities = ['service.install.v2', 'service.environment.secure.v1', 'service.disk-monitor.v1', 'service.environment-only.v1'];
  const fixture = () => ({ userId: 1, nodeId: 'node-1', memoryMb: 512, cpuPercent: 100, diskMb: 1024,
    egg: { manifest: adaptRepositoryEgg(structuredClone(discord)), isEnabled: true, approvalStatus: 'APPROVED', repository: { status: 'ENABLED' } },
    eggConfiguration: { sourceType: 'GIT', profileId: 'discordjs', runtimeVersion: '22', projectCommit: 'a'.repeat(40) } });
  const service = new ServiceCompatibilityService(prisma as unknown as PrismaService, environment as unknown as ServiceEnvironmentService, agent as unknown as AgentWebSocketLifecycle);
  beforeEach(() => { jest.resetAllMocks(); process.env.SERVICE_AGENT_COMMANDS_ENABLED = 'true'; prisma.service.findUnique.mockResolvedValue(fixture()); environment.metadata.mockResolvedValue({ missing: [] }); agent.isNodeConnected.mockReturnValue(true); agent.getNodeCapabilities.mockReturnValue(capabilities); });
  afterAll(() => { if (previousFlag === undefined) delete process.env.SERVICE_AGENT_COMMANDS_ENABLED; else process.env.SERVICE_AGENT_COMMANDS_ENABLED = previousFlag; });
  it('reports offline without inventing missing installer capabilities or reading stale capabilities', async () => {
    agent.isNodeConnected.mockReturnValue(false);
    expect((await service.get('service-1')).blockers).toEqual(['NODE_OFFLINE']);
    expect(agent.getNodeCapabilities).not.toHaveBeenCalled();
  });
  it('reports a missing assignment instead of an offline unassigned node', async () => {
    prisma.service.findUnique.mockResolvedValue({ ...fixture(), nodeId: null });
    expect((await service.get('service-1')).blockers).toEqual(['NODE_REQUIRED']);
  });
  it('still blocks a connected Agent that lacks the required installer', async () => {
    agent.getNodeCapabilities.mockReturnValue([]);
    expect((await service.get('service-1')).blockers).toEqual(['AGENT_INSTALL_EXECUTION_UNAVAILABLE']);
  });
  it('keeps the missing Git source blocker after the Agent connects', async () => {
    prisma.service.findUnique.mockResolvedValue({ ...fixture(), eggConfiguration: { sourceType: 'GIT' } });
    expect((await service.get('service-1')).blockers).toEqual(['PUBLIC_GIT_PROJECT_REQUIRED']);
  });
  it('checks pnpm support only after a connection is established', async () => {
    const input = fixture(); input.egg.manifest.catalog!.install.packageManager = 'pnpm'; prisma.service.findUnique.mockResolvedValue(input);
    agent.isNodeConnected.mockReturnValue(false);
    expect((await service.get('service-1')).blockers).toEqual(['NODE_OFFLINE']);
    agent.isNodeConnected.mockReturnValue(true);
    expect((await service.get('service-1')).blockers).toEqual(['AGENT_PACKAGE_MANAGER_UNAVAILABLE']);
  });
  it('allows an empty environment installation but blocks starting without project files', async () => {
    prisma.service.findUnique.mockResolvedValue({ ...fixture(), eggConfiguration: { sourceType: 'FILES', filesManifest: null } });
    agent.getNodeCapabilities.mockReturnValue([...capabilities, 'service.project-files.v1']);
    expect(await service.get('service-1')).toEqual(expect.objectContaining({ ready: true, blockers: [], startReady: false, startBlockers: ['PROJECT_FILES_REQUIRED'] }));
  });
  it('allows a connected compatible Agent when the remaining configuration is complete', async () => {
    expect((await service.get('service-1')).ready).toBe(true);
  });
});
