import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import {
  MINECRAFT_NETWORK,
  VALHEIM_NETWORK,
  steamGameRecipe,
  steamGameNetwork,
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  type EggNetwork,
} from '@shared/types';
import { allocatePortGroup } from '../service-port-allocator';
import { ServiceNetworkConfigurationService } from '../service-network-configuration.service';
import type { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';

const url = requireIntegrationDatabase();
describe('atomic Egg port groups on isolated PostgreSQL', () => {
  const run = randomUUID(),
    previous = process.env.DATABASE_URL;
  let db: PrismaService, nodeId: string, categoryId: string;
  let services: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    nodeId = (
      await db.node.create({
        data: {
          name: 'Network ' + run,
          tokenHash: run,
          connectionHost: 'localhost',
        },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({
        data: { key: 'network-' + run, name: 'Network test' },
      })
    ).id;
  });
  beforeEach(async () => {
    await db.nodePortReservation.deleteMany({ where: { nodeId } });
    await db.servicePortAllocation.deleteMany({ where: { nodeId } });
    await db.nodePortPool.deleteMany({ where: { nodeId } });
    await db.service.deleteMany({ where: { nodeId } });
    services = [];
    for (let i = 0; i < 3; i++)
      services.push(
        (
          await db.service.create({
            data: { name: 'Port test', nodeId, categoryId },
          })
        ).id,
      );
  });
  afterAll(async () => {
    try {
      if (nodeId) {
        await db.service.deleteMany({ where: { nodeId } });
        await db.node.delete({ where: { id: nodeId } });
      }
      if (categoryId)
        await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  const allocate = (
    serviceId: string,
    requirements: EggNetwork,
    port?: number,
  ) =>
    db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      return allocatePortGroup(tx, serviceId, nodeId, requirements, port);
    });
  const pool = (
    protocol: string,
    startPort: number,
    endPort: number,
    isEnabled = true,
  ) =>
    db.nodePortPool.create({
      data: { nodeId, protocol, startPort, endPort, isEnabled },
    });
  it('reserves a lower Rising World HTTP query atomically against game TCP collisions', async () => {
    const network = steamGameNetwork(
      steamGameRecipe('tyravex.risingworld.unity.vanilla')!,
    );
    await pool('udp', 32670, 32671);
    await pool('tcp', 32669, 32671);
    const result = await allocate(services[0], network, 32670);
    expect(
      result.map((p) => [p.protocol, p.hostPort, p.containerPort]),
    ).toEqual([
      ['udp', 32670, 32670],
      ['tcp', 32670, 32670],
      ['tcp', 32669, 32669],
    ]);
    await expect(allocate(services[1], network, 32671)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(1);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(2);
  });
  it('rejects a disabled lower query and supports the highest valid Rising World game port', async () => {
    const network = steamGameNetwork(
      steamGameRecipe('tyravex.risingworld.unity.vanilla')!,
    );
    await pool('udp', 65535, 65535);
    const tcp = await pool('tcp', 65534, 65535);
    await db.nodePortExclusion.create({
      data: { poolId: tcp.id, hostPort: 65534, state: 'DISABLED' },
    });
    for (const port of [1024, 65535])
      await expect(allocate(services[0], network, port)).rejects.toThrow(
        'NETWORK_PORT_GROUP_UNAVAILABLE',
      );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(0);
    await db.nodePortExclusion.deleteMany({ where: { poolId: tcp.id } });
    const allocated = await allocate(services[0], network, 65535);
    expect(allocated.map((p) => p.hostPort)).toEqual([65535, 65535, 65534]);
  });
  it('reserves the complete archive UDP pair and rolls back an unavailable third pair', async () => {
    await pool('udp', 32170, 32173);
    const network = nativeArchiveNetwork(
      nativeArchiveRecipe('tyravex.assaultcube.vanilla')!,
    );
    const attempts = await Promise.allSettled(
      services.map((id) => allocate(id, network)),
    );
    const successful = attempts.filter(
      (result) => result.status === 'fulfilled',
    );
    expect(successful).toHaveLength(2);
    expect(
      attempts.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    expect(
      successful
        .flatMap((result) => result.value.map((binding) => binding.hostPort))
        .sort(),
    ).toEqual([32170, 32171, 32172, 32173]);
    for (const result of successful) {
      expect(result.value).toHaveLength(2);
      for (const binding of result.value) {
        expect(binding.protocol).toBe('udp');
        expect(binding.containerPort).toBe(binding.hostPort);
      }
    }
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(2);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(2);
  });
  it('allocates MTA sparse UDP/TCP/ASE groups and rolls back blocked query ports', async () => {
    const network = nativeArchiveNetwork(
      nativeArchiveRecipe('tyravex.multitheftauto.vanilla')!,
    );
    await pool('udp', 22003, 22004);
    await pool('tcp', 22005, 22006);
    const queryPool = await pool('udp', 22126, 22127);
    await db.nodePortExclusion.create({
      data: { poolId: queryPool.id, hostPort: 22126, state: 'DISABLED' },
    });
    await expect(allocate(services[0], network, 22003)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(0);
    const allocated = await allocate(services[0], network);
    expect(
      allocated.map((p) => [p.protocol, p.hostPort, p.containerPort]),
    ).toEqual([
      ['udp', 22004, 22004],
      ['tcp', 22006, 22006],
      ['udp', 22127, 22127],
    ]);
    await expect(allocate(services[1], network, 22004)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(1);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(2);
  });
  it('allocates DST inside the vendor range and reserves all three ports', async () => {
    await pool('udp', 10990, 11022);
    const network = steamGameNetwork(
      steamGameRecipe('tyravex.dontstarvetogether.vanilla')!,
    );
    for (const invalid of [10997, 11019, 32170])
      await expect(allocate(services[0], network, invalid)).rejects.toThrow(
        'NETWORK_PORT_GROUP_UNAVAILABLE',
      );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    const results = await Promise.all(
      services.map((id) => allocate(id, network)),
    );
    expect(results.map((group) => group[0].hostPort).sort()).toEqual([
      10998, 11001, 11004,
    ]);
    expect(new Set(results.flat().map((row) => row.hostPort)).size).toBe(9);
  });
  it('refuses a DST range with no complete pool group and keeps existing data', async () => {
    await pool('udp', 11018, 11019);
    const network = steamGameNetwork(
      steamGameRecipe('tyravex.dontstarvetogether.vanilla')!,
    );
    await expect(allocate(services[0], network)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(0);
  });
  it('allocates complete native Steam groups atomically with identity mappings', async () => {
    await pool('udp', 32000, 32005);
    const requirements = steamGameNetwork(
      steamGameRecipe('tyravex.americasarmy.provinggrounds')!,
    );
    const results = await Promise.allSettled(
      services.map((id) => allocate(id, requirements)),
    );
    const successes = results.filter((row) => row.status === 'fulfilled');
    expect(successes).toHaveLength(2);
    expect(results.filter((row) => row.status === 'rejected')).toHaveLength(1);
    const hostPorts: number[] = [];
    for (const result of successes) {
      expect(result.value).toHaveLength(3);
      for (const binding of result.value) {
        expect(binding.containerPort).toBe(binding.hostPort);
        hostPorts.push(binding.hostPort);
      }
    }
    expect(new Set(hostPorts).size).toBe(6);
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(2);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(4);
  });
  it('serializes competing Valheim groups without collisions or partial reservations', async () => {
    await pool('udp', 2456, 2459);
    const results = await Promise.allSettled(
      services.map((id) => allocate(id, VALHEIM_NETWORK)),
    );
    expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(2);
    expect(results.filter((row) => row.status === 'rejected')).toHaveLength(1);
    expect(
      (
        await db.servicePortAllocation.findMany({
          where: { nodeId },
          orderBy: { hostPort: 'asc' },
        })
      ).map((row) => row.hostPort),
    ).toEqual([2456, 2458]);
    expect(
      (
        await db.nodePortReservation.findMany({
          where: { nodeId },
          orderBy: { hostPort: 'asc' },
        })
      ).map((row) => row.hostPort),
    ).toEqual([2457, 2459]);
  });
  it('rejects disabled or incomplete pools and rolls the transaction back', async () => {
    await pool('udp', 2456, 2456);
    await pool('udp', 2457, 2460, false);
    await expect(allocate(services[0], VALHEIM_NETWORK, 2456)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(0);
  });
  it('allows the same number across TCP and UDP but checks both allocation tables', async () => {
    await pool('tcp', 25565, 25570);
    await pool('udp', 25565, 25570);
    await allocate(services[0], MINECRAFT_NETWORK, 25565);
    await allocate(services[1], VALHEIM_NETWORK, 25565);
    await db.nodePortReservation.create({
      data: {
        nodeId,
        serviceId: services[0],
        protocol: 'tcp',
        hostPort: 25567,
        label: 'manual',
      },
    });
    await expect(
      allocate(services[2], MINECRAFT_NETWORK, 25567),
    ).rejects.toThrow('NETWORK_PORT_GROUP_UNAVAILABLE');
    await expect(
      allocate(services[2], MINECRAFT_NETWORK, 25565),
    ).rejects.toThrow('NETWORK_PORT_GROUP_UNAVAILABLE');
  });
  it('retains complete existing groups when pools are disabled but never ignores foreign collisions', async () => {
    const row = await pool('udp', 2456, 2460);
    await allocate(services[0], VALHEIM_NETWORK, 2456);
    await db.nodePortPool.update({
      where: { id: row.id },
      data: { isEnabled: false },
    });
    expect(await allocate(services[0], VALHEIM_NETWORK)).toHaveLength(2);
    await db.nodePortReservation.create({
      data: {
        nodeId,
        serviceId: services[1],
        hostPort: 2456,
        protocol: 'udp',
        label: 'legacy-collision',
      },
    });
    await expect(allocate(services[0], VALHEIM_NETWORK)).rejects.toThrow(
      'NETWORK_POOL_REQUIRED',
    );
  });
  it('adds Egg rules without changing zone defaults and migrates equivalent role permissions', async () => {
    const role = await db.role.create({
      data: { name: 'Network migration ' + run },
    });
    try {
      const old = await db.permission.upsert({
        where: { name: 'node:manage' },
        create: { name: 'node:manage' },
        update: {},
      });
      await db.role.update({
        where: { id: role.id },
        data: { permissions: { connect: { id: old.id } } },
      });
      const sql = readFileSync(
        resolve(
          'prisma/migrations/20261127010000_egg_network_domains/migration.sql',
        ),
        'utf8',
      );
      const grant = sql.slice(sql.indexOf('INSERT INTO "_PermissionToRole"'));
      await db.$executeRawUnsafe(grant);
      await db.$executeRawUnsafe(grant);
      expect(
        (
          await db.role.findUniqueOrThrow({
            where: { id: role.id },
            include: { permissions: true },
          })
        ).permissions
          .map((row) => row.name)
          .sort(),
      ).toEqual(['network:manage', 'node:manage']);
      const zone = await db.domainZone.create({
        data: { hostname: run + '.example.com' },
      });
      try {
        expect(zone.allowedEggKeys).toEqual([]);
      } finally {
        await db.domainZone.delete({ where: { id: zone.id } });
      }
      expect(
        await db.permission.count({
          where: {
            name: {
              in: [
                'domain:read',
                'domain:manage',
                'network:read',
                'network:manage',
              ],
            },
          },
        }),
      ).toBe(4);
    } finally {
      await db.role.delete({ where: { id: role.id } });
    }
  });

  it('checks stopped state without nested row locks and rejects a completed start that raced the check', async () => {
    const owner = await db.user.create({
      data: {
        username: 'network-' + run,
        email: run + '@network.test.invalid',
        password: 'fixture',
      },
    });
    const repository = await db.eggRepository.create({
      data: { name: 'Network fixture', url: 'https://example.com/' + run },
    });
    const egg = await db.egg.create({
      data: {
        repositoryId: repository.id,
        key: 'network.fixture',
        version: '1.0.0',
        name: 'Network fixture',
        manifest: { category: 'bot' },
      },
    });
    const serviceId = services[0];
    const agent = {
      getNodeSessionId: () => 'session',
      getNodeCapabilities: () => ['service.network.v1', 'service.metrics.v1'],
    };
    let createCompletedJob = false;
    const workspace = {
      execute: jest.fn(async () => {
        // A separate transaction must acquire Service immediately: the caller must not hold its lock during RPC.
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE NOWAIT`;
        });
        if (createCompletedJob)
          await db.job.create({
            data: {
              userId: owner.id,
              serviceId,
              type: 'START',
              status: 'COMPLETED',
              finishedAt: new Date(),
            },
          });
        return { running: false };
      }),
    };
    const configuration = new ServiceNetworkConfigurationService(
      db,
      workspace as unknown as ServiceWorkspaceBroker,
      agent as unknown as AgentWebSocketLifecycle,
    );
    try {
      let service = await db.service.update({
        where: { id: serviceId },
        data: { userId: owner.id, eggId: egg.id, installStatus: 'INSTALLED' },
      });
      await expect(
        configuration.save(owner.id, serviceId, {
          enabled: false,
          expectedUpdatedAt: service.updatedAt.toISOString(),
        }),
      ).resolves.toEqual({ saved: true });
      expect(workspace.execute).toHaveBeenCalledTimes(1);
      service = await db.service.findUniqueOrThrow({
        where: { id: serviceId },
      });
      createCompletedJob = true;
      await expect(
        configuration.save(owner.id, serviceId, {
          enabled: false,
          expectedUpdatedAt: service.updatedAt.toISOString(),
        }),
      ).rejects.toThrow('NETWORK_CONFIGURATION_CHANGED');
      expect(
        (await db.service.findUniqueOrThrow({ where: { id: serviceId } }))
          .updatedAt,
      ).toEqual(service.updatedAt);
    } finally {
      await db.job.deleteMany({ where: { serviceId } });
      await db.adminAuditLog.deleteMany({ where: { targetId: serviceId } });
      await db.service.update({
        where: { id: serviceId },
        data: { userId: null, eggId: null, installStatus: 'DRAFT' },
      });
      await db.egg.delete({ where: { id: egg.id } });
      await db.eggRepository.delete({ where: { id: repository.id } });
      await db.user.delete({ where: { id: owner.id } });
    }
  });
});
