import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { MINECRAFT_NETWORK, VALHEIM_NETWORK } from '@shared/types';
import { NodePortStateService } from '../node-port-state.service';
import { NodeNetworkService } from '../../node-network.service';
import { allocatePortGroup } from '../../service-port-allocator';
import { minecraftPortOptions } from '../../minecraft-port-options';
import { NetworkAdministrationService } from '../../administration/network-administration.service';

const url = requireIntegrationDatabase();
describe('individual port availability on isolated PostgreSQL', () => {
  const marker = randomUUID(),
    previous = process.env.DATABASE_URL;
  let db: PrismaService, nodeId: string, categoryId: string, actorId: number;
  let services: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    nodeId = (
      await db.node.create({
        data: { name: marker, tokenHash: marker, connectionHost: 'localhost' },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({ data: { key: marker, name: marker } })
    ).id;
    actorId = (
      await db.user.create({
        data: {
          username: marker,
          email: marker + '@example.test',
          password: 'not-a-login-hash',
        },
      })
    ).id;
  });
  beforeEach(async () => {
    await db.service.deleteMany({ where: { nodeId } });
    await db.nodePortPool.deleteMany({ where: { nodeId } });
    services = [];
    for (let i = 0; i < 2; i++)
      services.push(
        (
          await db.service.create({
            data: { name: marker, nodeId, categoryId },
          })
        ).id,
      );
  });
  afterAll(async () => {
    try {
      await db.service.deleteMany({ where: { nodeId } });
      await db.node.delete({ where: { id: nodeId } });
      await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.adminAuditLog.deleteMany({ where: { actorId } });
      await db.user.delete({ where: { id: actorId } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  const pool = (protocol = 'tcp') =>
    db.nodePortPool.create({
      data: { nodeId, protocol, startPort: 25565, endPort: 25570 },
    });
  const change = (
    poolId: string,
    port: number,
    state: string,
    target = nodeId,
  ) =>
    new NodePortStateService(db).change(actorId, target, poolId, String(port), {
      state,
    });
  const allocate = (serviceId: string, port?: number, steam = false) =>
    db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      return allocatePortGroup(
        tx,
        serviceId,
        nodeId,
        steam ? VALHEIM_NETWORK : MINECRAFT_NETWORK,
        port,
      );
    });
  it('blocks manual and automatic claims until a disabled port is restored', async () => {
    const row = await pool();
    await change(row.id, 25565, 'DISABLED');
    await expect(
      new NodeNetworkService(db).reserve(actorId, nodeId, {
        serviceId: services[0],
        port: 25565,
        protocol: 'tcp',
        label: '',
      }),
    ).rejects.toThrow('NETWORK_PORT_OUTSIDE_POOL');
    await expect(allocate(services[0], 25565)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect((await allocate(services[0]))[0].hostPort).toBe(25566);
    await change(row.id, 25565, 'ENABLED');
    expect((await allocate(services[1], 25565))[0].hostPort).toBe(25565);
    expect(
      await db.nodePortExclusion.count({ where: { poolId: row.id } }),
    ).toBe(0);
  });
  it('retains an existing assignment when disabled and refuses to remove an occupied port', async () => {
    const row = await pool();
    await allocate(services[0], 25565);
    await change(row.id, 25565, 'DISABLED');
    expect((await allocate(services[0], 25565))[0].hostPort).toBe(25565);
    await expect(change(row.id, 25565, 'REMOVED')).rejects.toThrow(
      'NETWORK_PORT_IN_USE',
    );
    expect(
      await db.servicePortAllocation.findUnique({
        where: { serviceId: services[0] },
      }),
    ).toMatchObject({ hostPort: 25565 });
    const result = await new NetworkAdministrationService(db).pools({ nodeId });
    expect(result.items[0]).toMatchObject({
      usedPorts: 1,
      unavailablePorts: 1,
      excludedPorts: 1,
    });
  });
  it('removes a free port without splitting the pool, and excludes it from Minecraft suggestions', async () => {
    const row = await pool();
    await change(row.id, 25565, 'REMOVED');
    expect(
      (await minecraftPortOptions(db, nodeId, services[0])).available,
    ).not.toContain(25565);
    expect(await db.nodePortPool.count({ where: { nodeId } })).toBe(1);
    const view = await new NodeNetworkService(db).get(nodeId, true);
    expect(view.pools[0].exclusions).toEqual([
      { hostPort: 25565, state: 'REMOVED' },
    ]);
    expect(
      (await new NetworkAdministrationService(db).pools({ nodeId })).items[0],
    ).toMatchObject({ usedPorts: 0, unavailablePorts: 1 });
    await change(row.id, 25565, 'ENABLED');
    expect(
      (await minecraftPortOptions(db, nodeId, services[0])).available,
    ).toContain(25565);
  });
  it('rejects a group whose secondary UDP port is excluded, without partial allocation', async () => {
    const row = await pool('udp');
    await change(row.id, 25566, 'REMOVED');
    await expect(allocate(services[0], 25565, true)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    expect(await db.servicePortAllocation.count({ where: { nodeId } })).toBe(0);
    expect(await db.nodePortReservation.count({ where: { nodeId } })).toBe(0);
    expect(
      (await allocate(services[0], undefined, true)).map(
        (port) => port.hostPort,
      ),
    ).toEqual([25567, 25568]);
  });
  it('serializes simultaneous removal and allocation so no removed port receives a new assignment', async () => {
    const row = await pool();
    const results = await Promise.allSettled([
      change(row.id, 25565, 'REMOVED'),
      allocate(services[0], 25565),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const exclusion = await db.nodePortExclusion.findUnique({
      where: { poolId_hostPort: { poolId: row.id, hostPort: 25565 } },
    });
    const assignment = await db.servicePortAllocation.findUnique({
      where: { serviceId: services[0] },
    });
    expect(Boolean(exclusion) !== Boolean(assignment)).toBe(true);
  });
  it('validates pool ownership, bounds and states, and records readable audit metadata', async () => {
    const row = await pool();
    await expect(
      change(row.id, 25565, 'DISABLED', 'another-node'),
    ).rejects.toThrow('NETWORK_POOL_NOT_FOUND');
    await expect(change(row.id, 26000, 'DISABLED')).rejects.toThrow(
      'NETWORK_PORT_OUTSIDE_POOL',
    );
    await expect(change(row.id, 25565, 'anything')).rejects.toThrow(
      'NETWORK_INVALID_INPUT',
    );
    await change(row.id, 25565, 'DISABLED');
    expect(
      await db.adminAuditLog.findFirst({
        where: { actorId, targetId: nodeId, action: 'NODE_PORT_DISABLED' },
        orderBy: { createdAt: 'desc' },
      }),
    ).toMatchObject({
      metadata: {
        poolId: row.id,
        port: 25565,
        protocol: 'tcp',
        previous: { state: 'ENABLED' },
        next: { state: 'DISABLED' },
      },
    });
  });
});
