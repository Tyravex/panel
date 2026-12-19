import { ServiceMinecraftService } from '../service-minecraft.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { MinecraftVersionsService } from '../minecraft-versions.service';

describe('Minecraft configuration access and installation locks', () => {
  const revision = new Date('2026-11-20T10:00:00Z');
  const manifest = {
    catalog: {
      install: { mode: 'minecraft' },
      minecraft: { versions: { channels: ['release'], allowlist: [] } },
      versions: [{ version: '21', image: 'eclipse-temurin:21-jre' }],
    },
  };
  const row = () => ({
    id: 'service-1',
    userId: 42,
    nodeId: 'node-1',
    eggId: 'egg-1',
    installStatus: 'DRAFT',
    updatedAt: revision,
    memoryMb: 2048,
    diskMb: 4096,
    egg: { id: 'egg-1', repositoryId: 'repo', manifest },
    portAllocation: {
      serviceId: 'service-1',
      nodeId: 'node-1',
      hostPort: 25565,
      protocol: 'tcp',
      addressId: null,
      bindIp: '0.0.0.0',
    },
  });
  const input = () => ({
    version: '1.21.4',
    expectedUpdatedAt: revision.toISOString(),
    hostPort: 25565,
    eulaAccepted: true as const,
  });
  function databaseFixture() {
    const tx = {
      serviceMember: { findUnique: jest.fn().mockResolvedValue(null) },
      nodeAddress: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      service: {
        findFirst: jest.fn().mockResolvedValue(row()),
        findUnique: jest.fn().mockResolvedValue(row()),
        update: jest.fn(),
      },
      egg: {
        findUnique: jest.fn().mockResolvedValue({
          isEnabled: true,
          repository: { status: 'ENABLED', archivedAt: null },
        }),
      },
      job: { count: jest.fn().mockResolvedValue(0) },
      serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) },
      serviceScheduleRun: { count: jest.fn().mockResolvedValue(0) },
      servicePortAllocation: {
        upsert: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(row().portAllocation),
        findMany: jest.fn().mockResolvedValue([]),
      },
      serviceMinecraftConfiguration: {
        upsert: jest.fn<
          Promise<unknown>,
          [{ create: Record<string, unknown> }]
        >(),
      },
      serviceEggConfiguration: { upsert: jest.fn() },
      serviceSoftwareConfiguration: {
        upsert: jest.fn(),
        deleteMany: jest.fn(),
      },
      adminAuditLog: { create: jest.fn() },
      $queryRaw: jest.fn(),
      serviceDomain: { count: jest.fn().mockResolvedValue(0) },
      nodePortReservation: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        deleteMany: jest.fn(),
      },
      nodePortPool: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([
          {
            protocol: 'tcp',
            startPort: 25565,
            endPort: 25570,
            isEnabled: true,
          },
        ]),
      },
    };
    return {
      ...tx,
      $transaction: jest.fn(
        (run: (transaction: typeof tx) => Promise<unknown>) => run(tx),
      ),
    };
  }
  function versionsFixture() {
    return {
      list: jest.fn().mockResolvedValue([]),
      resolve: jest.fn().mockResolvedValue({
        version: '1.21.4',
        javaMajor: 21,
        url: `https://piston-data.mojang.com/v1/objects/${'a'.repeat(40)}/server.jar`,
        sha1: 'a'.repeat(40),
        bytes: 1024,
      }),
    };
  }
  let db: ReturnType<typeof databaseFixture>;
  let versions: ReturnType<typeof versionsFixture>;
  let service: ServiceMinecraftService;
  beforeEach(() => {
    db = databaseFixture();
    versions = versionsFixture();
    service = new ServiceMinecraftService(
      db as unknown as PrismaService,
      versions as unknown as MinecraftVersionsService,
    );
  });
  it('authorizes owner reads before fetching configuration metadata', async () => {
    await service.get('service-1', 42);
    expect(db.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining<unknown>({
        where: { id: 'service-1' },
      }),
    );
    expect(db.service.findUnique).toHaveBeenCalledWith({
      where: { id: 'service-1' },
      select: { userId: true },
    });
  });
  it('does not fetch version metadata for an inaccessible service', async () => {
    db.service.findFirst.mockResolvedValue(null);
    await expect(service.get('service-1', 99)).rejects.toThrow('not found');
    expect(versions.list).not.toHaveBeenCalled();
  });
  it.each(['service:view', 'service:minecraft:configuration:view'])(
    'does not expose provisioning configuration with only %s',
    async (grant) => {
      db.serviceMember.findUnique.mockResolvedValue({
        permissions: ['service:view', grant],
        user: { isActive: true },
      } as never);
      await expect(service.get('service-1', 99)).rejects.toThrow(
        'SERVICE_PERMISSION_REQUIRED',
      );
      expect(versions.list).not.toHaveBeenCalled();
      expect(db.nodeAddress.findMany).not.toHaveBeenCalled();
    },
  );
  it('omits all network data for software readers without network access', async () => {
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: ['service:view', 'service:software:view'],
      user: { isActive: true },
    } as never);
    db.service.findFirst.mockResolvedValue({
      ...row(),
      minecraftConfiguration: {
        version: '1.21.4',
        javaMajor: 21,
        eulaAcceptedAt: revision,
      },
    } as never);
    const result = await service.get('service-1', 99);
    expect(result.networkAllocated).toBe(true);
    expect(result.configuration).toEqual({
      version: '1.21.4',
      javaMajor: 21,
      eulaAcceptedAt: revision.toISOString(),
    });
    for (const key of [
      'allocatedPort',
      'addressId',
      'addresses',
      'portOptions',
    ])
      expect(result).not.toHaveProperty(key);
    expect(db.nodeAddress.findMany).not.toHaveBeenCalled();
    expect(db.nodePortPool.findMany).not.toHaveBeenCalled();
  });
  it('retains the assigned endpoint for software readers with explicit network access', async () => {
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: [
        'service:view',
        'service:software:view',
        'service:network:view',
      ],
      user: { isActive: true },
    } as never);
    const result = await service.get('service-1', 99);
    expect(result.allocatedPort).toBe(25565);
    expect(result.addresses).toBeUndefined();
    expect(db.nodeAddress.findMany).not.toHaveBeenCalled();
  });
  it('rechecks software access after version metadata has loaded', async () => {
    db.serviceMember.findUnique
      .mockResolvedValueOnce({
        permissions: ['service:view', 'service:software:view'],
        user: { isActive: true },
      } as never)
      .mockResolvedValue({
        permissions: ['service:view'],
        user: { isActive: true },
      } as never);
    await expect(service.get('service-1', 99)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(versions.list).toHaveBeenCalled();
  });
  it('requires explicit EULA consent before fetching an artifact or taking database locks', async () => {
    await expect(
      service.save(
        42,
        'service-1',
        { ...input(), eulaAccepted: false } as never,
        42,
      ),
    ).rejects.toThrow('accept the EULA');
    expect(versions.resolve).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it.each(['INSTALLED', 'INSTALLING', 'FAILED'])(
    'cannot reconfigure a %s service',
    async (installStatus) => {
      db.service.findUnique.mockResolvedValue({ ...row(), installStatus });
      await expect(service.save(42, 'service-1', input(), 42)).rejects.toThrow(
        'locked after installation',
      );
      expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
    },
  );
  it('rejects stale revisions under the service lock', async () => {
    await expect(
      service.save(
        42,
        'service-1',
        { ...input(), expectedUpdatedAt: new Date(0).toISOString() },
        42,
      ),
    ).rejects.toThrow('Service changed');
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it.each(['job', 'serviceWorkspaceOperation', 'serviceScheduleRun'] as const)(
    'preserves a service reserved by %s',
    async (delegate) => {
      db[delegate].count.mockResolvedValue(1);
      await expect(service.save(42, 'service-1', input(), 42)).rejects.toThrow(
        'operation is active',
      );
      expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
    },
  );
  it('binds port, pinned artifact, selected Java and EULA evidence to the same service', async () => {
    db.servicePortAllocation.findUnique.mockResolvedValue(null);
    await service.save(42, 'service-1', input());
    expect(db.servicePortAllocation.upsert).toHaveBeenCalledWith(
      expect.objectContaining<unknown>({
        create: {
          serviceId: 'service-1',
          nodeId: 'node-1',
          hostPort: 25565,
          protocol: 'tcp',
          addressId: null,
          bindIp: '0.0.0.0',
        },
      }),
    );
    expect(
      db.serviceMinecraftConfiguration.upsert.mock.calls[0][0].create,
    ).toMatchObject({ version: '1.21.4', javaMajor: 21, eulaAcceptedById: 42 });
    expect(db.service.update).toHaveBeenCalledWith({
      where: { id: 'service-1' },
      data: { dockerImage: 'eclipse-temurin:21-jre' },
    });
  });
  it('saves owner software settings without reallocating the assigned port', async () => {
    await service.save(42, 'service-1', input(), 42);
    expect(db.serviceMinecraftConfiguration.upsert).toHaveBeenCalled();
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
    expect(db.nodePortReservation.deleteMany).not.toHaveBeenCalled();
  });
  it.each([{ hostPort: 25566 }, { addressId: 'other-address' }])(
    'rejects owner allocation changes %# before fetching version metadata',
    async (change) => {
      await expect(
        service.save(42, 'service-1', { ...input(), ...change }, 42),
      ).rejects.toThrow('NETWORK_ADMIN_MANAGED');
      expect(versions.resolve).not.toHaveBeenCalled();
      expect(db.$transaction).not.toHaveBeenCalled();
    },
  );
  it('rechecks the allocation under the service lock', async () => {
    db.servicePortAllocation.findUnique.mockResolvedValue({
      ...row().portAllocation,
      hostPort: 25570,
    });
    await expect(service.save(42, 'service-1', input(), 42)).rejects.toThrow(
      'NETWORK_ADMIN_MANAGED',
    );
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
    expect(db.serviceMinecraftConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('allows a member to change software without changing its managed allocation', async () => {
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: [
        'service:view',
        'service:software:view',
        'service:software:manage',
      ],
      user: { isActive: true },
    });
    await service.save(99, 'service-1', input(), 99);
    expect(db.serviceMinecraftConfiguration.upsert).toHaveBeenCalled();
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
  });
  it('rechecks member software permission under the service lock', async () => {
    db.serviceMember.findUnique
      .mockResolvedValueOnce({
        permissions: [
          'service:view',
          'service:software:view',
          'service:software:manage',
        ],
        user: { isActive: true },
      })
      .mockResolvedValue(null);
    await expect(service.save(99, 'service-1', input(), 99)).rejects.toThrow(
      'Service not found',
    );
    expect(db.serviceMinecraftConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('uses the panel allocation when a software operator cannot read or submit the port', async () => {
    db.serviceMember.findUnique.mockResolvedValue({
      permissions: [
        'service:view',
        'service:software:view',
        'service:software:manage',
      ],
      user: { isActive: true },
    });
    const softwareInput = { ...input(), hostPort: undefined };
    await service.save(99, 'service-1', softwareInput, 99);
    expect(db.serviceMinecraftConfiguration.upsert).toHaveBeenCalled();
    expect(db.servicePortAllocation.upsert).not.toHaveBeenCalled();
    expect(db.nodeAddress.findMany).not.toHaveBeenCalled();
    expect(db.nodePortPool.findMany).not.toHaveBeenCalled();
  });
  it('still requires administrators to select an explicit allocation port', async () => {
    const softwareInput = { ...input(), hostPort: undefined };
    await expect(service.save(42, 'service-1', softwareInput)).rejects.toThrow(
      'Select a Minecraft version',
    );
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
