import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { MINECRAFT_NETWORK, VALHEIM_NETWORK } from '@shared/types';
import { allocatePortGroup } from '../../service-port-allocator';

const url = requireIntegrationDatabase();
describe('multiple node addresses on isolated PostgreSQL', () => {
  const marker = randomUUID(),
    previous = process.env.DATABASE_URL;
  let db: PrismaService, nodeId: string, categoryId: string;
  let services: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    nodeId = (
      await db.node.create({ data: { name: marker, tokenHash: marker } })
    ).id;
    categoryId = (
      await db.serviceCategory.create({
        data: { key: marker, name: 'Address test' },
      })
    ).id;
  });
  beforeEach(async () => {
    await db.service.deleteMany({ where: { nodeId } });
    await db.nodePortPool.deleteMany({ where: { nodeId } });
    await db.nodeAddress.deleteMany({ where: { nodeId } });
    services = [];
    for (let i = 0; i < 3; i++)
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
      if (nodeId) {
        await db.service.deleteMany({ where: { nodeId } });
        await db.nodePortPool.deleteMany({ where: { nodeId } });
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
  async function address(host: string, bindIp: string, isDefault = false) {
    const row = await db.nodeAddress.create({
      data: { nodeId, name: host, host, bindIp, isDefault },
    });
    await db.nodePortPool.createMany({
      data: [
        { protocol: 'tcp', startPort: 25565, endPort: 25570 },
        { protocol: 'udp', startPort: 2456, endPort: 2460 },
      ].map((pool) => ({ nodeId, addressId: row.id, bindIp, ...pool })),
    });
    return row;
  }
  const allocate = (serviceId: string, addressId?: string, steam = false) =>
    db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      return allocatePortGroup(
        tx,
        serviceId,
        nodeId,
        steam ? VALHEIM_NETWORK : MINECRAFT_NETWORK,
        steam ? 2456 : 25565,
        addressId,
      );
    });
  it('reuses one port on different concrete IPs under concurrent allocation', async () => {
    const first = await address('198.51.100.1', '192.168.1.1', true),
      second = await address('198.51.100.2', '192.168.1.2');
    const groups = await Promise.all([
      allocate(services[0], first.id),
      allocate(services[1], second.id),
    ]);
    expect(groups.map((group) => group[0].hostPort)).toEqual([25565, 25565]);
    expect(groups.map((group) => group[0].hostIp)).toEqual([
      '192.168.1.1',
      '192.168.1.2',
    ]);
    await expect(allocate(services[2], first.id)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
  });
  it('keeps aliases in the same bind scope and rejects wildcard collisions', async () => {
    const first = await address('198.51.100.1', '192.168.1.1', true),
      alias = await address('games.example.com', '192.168.1.1'),
      wildcard = await address('localhost', '0.0.0.0');
    await allocate(services[0], first.id);
    await expect(allocate(services[1], alias.id)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
    await expect(allocate(services[1], wildcard.id)).rejects.toThrow(
      'NETWORK_PORT_GROUP_UNAVAILABLE',
    );
  });
  it('retains a disabled existing address while blocking new claims and keeps UDP pairs together', async () => {
    const first = await address('198.51.100.1', '192.168.1.1', true);
    await allocate(services[0], first.id, true);
    await db.nodeAddress.update({
      where: { id: first.id },
      data: { isEnabled: false, isDefault: false },
    });
    expect(await allocate(services[0], undefined, true)).toHaveLength(2);
    await expect(allocate(services[1], first.id, true)).rejects.toThrow(
      'NETWORK_ADDRESS_UNAVAILABLE',
    );
    expect(
      await db.nodePortReservation.findFirst({
        where: { serviceId: services[0] },
      }),
    ).toMatchObject({
      addressId: first.id,
      bindIp: '192.168.1.1',
      hostPort: 2457,
    });
  });
  it('rejects allocation references to an address on another node at the database boundary', async () => {
    const row = await address('198.51.100.1', '192.168.1.1', true);
    const other = await db.node.create({
      data: { name: marker, tokenHash: randomUUID() },
    });
    try {
      await expect(
        db.servicePortAllocation.create({
          data: {
            serviceId: services[0],
            nodeId: other.id,
            addressId: row.id,
            bindIp: row.bindIp,
            hostPort: 25565,
          },
        }),
      ).rejects.toThrow();
      await expect(
        db.servicePortAllocation.create({
          data: {
            serviceId: services[0],
            nodeId,
            addressId: row.id,
            bindIp: '192.168.1.2',
            hostPort: 25565,
          },
        }),
      ).rejects.toThrow();
    } finally {
      await db.node.delete({ where: { id: other.id } });
    }
  });
  it('backfills legacy addresses, wildcard bindings and existing allocations without changing ports', async () => {
    const client = new Client({ connectionString: url });
    await client.connect();
    const schema = 'address_migration_' + randomUUID().replaceAll('-', '');
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      await client.query(
        `CREATE TABLE "Node" ("id" TEXT PRIMARY KEY, "connectionHost" TEXT); CREATE TABLE "NodeDomainEndpoint" ("nodeId" TEXT, "hostname" TEXT, "ipv4" TEXT, "ipv6" TEXT); CREATE TABLE "NodePortPool" ("id" TEXT PRIMARY KEY, "nodeId" TEXT); CREATE TABLE "ServicePortAllocation" ("serviceId" TEXT PRIMARY KEY, "nodeId" TEXT, "hostPort" INT, "protocol" TEXT); CREATE TABLE "NodePortReservation" ("id" TEXT PRIMARY KEY, "nodeId" TEXT, "hostPort" INT, "protocol" TEXT); CREATE UNIQUE INDEX "ServicePortAllocation_nodeId_hostPort_protocol_key" ON "ServicePortAllocation"("nodeId", "hostPort", "protocol"); CREATE UNIQUE INDEX "NodePortReservation_nodeId_hostPort_protocol_key" ON "NodePortReservation"("nodeId", "hostPort", "protocol"); INSERT INTO "Node" VALUES ('legacy', 'localhost'); INSERT INTO "NodePortPool" VALUES ('pool', 'legacy'); INSERT INTO "ServicePortAllocation" VALUES ('service', 'legacy', 25565, 'tcp'); INSERT INTO "NodePortReservation" VALUES ('reservation', 'legacy', 2457, 'udp');`,
      );
      await client.query(
        readFileSync(
          resolve(
            'prisma/migrations/20261128010000_node_addresses/migration.sql',
          ),
          'utf8',
        ),
      );
      expect(
        (
          await client.query(
            'SELECT "host", "bindIp", "isDefault" FROM "NodeAddress"',
          )
        ).rows,
      ).toEqual([{ host: 'localhost', bindIp: '0.0.0.0', isDefault: true }]);
      expect(
        (
          await client.query(
            'SELECT "hostPort", "addressId", "bindIp" FROM "ServicePortAllocation"',
          )
        ).rows,
      ).toEqual([
        {
          hostPort: 25565,
          addressId: 'legacy-address:legacy',
          bindIp: '0.0.0.0',
        },
      ]);
    } finally {
      await client.query('RESET search_path');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await client.end();
    }
  });
});
