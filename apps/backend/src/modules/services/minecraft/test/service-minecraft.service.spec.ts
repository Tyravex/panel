import { ServiceMinecraftService } from '../service-minecraft.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { MinecraftVersionsService } from '../minecraft-versions.service';

describe('Minecraft configuration access and installation locks', () => {
  const revision = new Date('2026-11-20T10:00:00Z');
  const manifest = { catalog: { install: { mode: 'minecraft' }, minecraft: { versions: { channels: ['release'], allowlist: [] } }, versions: [{ version: '21', image: 'eclipse-temurin:21-jre' }] } };
  const row = () => ({ id: 'service-1', userId: 42, nodeId: 'node-1', eggId: 'egg-1', installStatus: 'DRAFT', updatedAt: revision, memoryMb: 2048, diskMb: 4096, egg: { id: 'egg-1', repositoryId: 'repo', manifest } });
  const input = () => ({ version: '1.21.4', expectedUpdatedAt: revision.toISOString(), hostPort: 25565, eulaAccepted: true as const });
  let db: any; let versions: any; let service: ServiceMinecraftService;
  beforeEach(() => {
    db = { service: { findFirst: jest.fn().mockResolvedValue(row()), findUnique: jest.fn().mockResolvedValue(row()), update: jest.fn() }, egg: { findUnique: jest.fn().mockResolvedValue({ isEnabled: true, approvalStatus: 'APPROVED', repository: { status: 'ENABLED', archivedAt: null } }) },
      job: { count: jest.fn().mockResolvedValue(0) }, serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) }, serviceScheduleRun: { count: jest.fn().mockResolvedValue(0) }, servicePortAllocation: { upsert: jest.fn() }, serviceMinecraftConfiguration: { upsert: jest.fn() }, serviceEggConfiguration: { upsert: jest.fn() }, adminAuditLog: { create: jest.fn() }, $queryRaw: jest.fn() };
    db.$transaction = jest.fn((fn: any) => fn(db));
    db.servicePortAllocation.findUnique = jest.fn().mockResolvedValue(null);
    db.serviceDomain = { count: jest.fn().mockResolvedValue(0) };
    db.nodePortReservation = { count: jest.fn().mockResolvedValue(0), deleteMany: jest.fn() };
    db.nodePortPool = { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) };
    versions = { list: jest.fn().mockResolvedValue([]), resolve: jest.fn().mockResolvedValue({ version: '1.21.4', javaMajor: 21, url: `https://piston-data.mojang.com/v1/objects/${'a'.repeat(40)}/server.jar`, sha1: 'a'.repeat(40), bytes: 1024 }) };
    service = new ServiceMinecraftService(db as PrismaService, versions as MinecraftVersionsService);
  });
  it('scopes owner reads to the authenticated owner', async () => {
    await service.get('service-1', 42);
    expect(db.service.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'service-1', userId: 42 } }));
  });
  it('does not fetch version metadata for an inaccessible service', async () => {
    db.service.findFirst.mockResolvedValue(null);
    await expect(service.get('service-1', 99)).rejects.toThrow('not found'); expect(versions.list).not.toHaveBeenCalled();
  });
  it('requires explicit EULA consent before fetching an artifact or taking database locks', async () => {
    await expect(service.save(42, 'service-1', { ...input(), eulaAccepted: false } as any, 42)).rejects.toThrow('accept the EULA');
    expect(versions.resolve).not.toHaveBeenCalled(); expect(db.$transaction).not.toHaveBeenCalled();
  });
  it.each(['INSTALLED', 'INSTALLING', 'FAILED'])('cannot reconfigure a %s service', async installStatus => {
    db.service.findUnique.mockResolvedValue({ ...row(), installStatus });
    await expect(service.save(42, 'service-1', input(), 42)).rejects.toThrow('locked after installation'); expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it('rejects stale revisions under the service lock', async () => {
    await expect(service.save(42, 'service-1', { ...input(), expectedUpdatedAt: new Date(0).toISOString() }, 42)).rejects.toThrow('Service changed');
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it.each(['job', 'serviceWorkspaceOperation', 'serviceScheduleRun'])('preserves a service reserved by %s', async delegate => {
    db[delegate].count.mockResolvedValue(1);
    await expect(service.save(42, 'service-1', input(), 42)).rejects.toThrow('operation is active'); expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it('binds port, pinned artifact, selected Java and EULA evidence to the same service', async () => {
    await service.save(42, 'service-1', input(), 42);
    expect(db.servicePortAllocation.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { serviceId: 'service-1', nodeId: 'node-1', hostPort: 25565, protocol: 'tcp' } }));
    expect(db.serviceMinecraftConfiguration.upsert.mock.calls[0][0].create).toMatchObject({ version: '1.21.4', javaMajor: 21, eulaAcceptedById: 42 });
    expect(db.service.update).toHaveBeenCalledWith({ where: { id: 'service-1' }, data: { dockerImage: 'eclipse-temurin:21-jre' } });
  });
});
