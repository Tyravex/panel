import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NetworkAdministrationService } from '../network-administration.service';
import { DomainAssignmentsService } from '@/modules/domains/administration/domain-assignments.service';

const url = requireIntegrationDatabase();
describe('central network lists on isolated PostgreSQL', () => {
  const run = randomUUID(),
    previous = process.env.DATABASE_URL;
  let db: PrismaService,
    network: NetworkAdministrationService,
    domains: DomainAssignmentsService;
  let nodeId: string, categoryId: string, serviceId: string;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    network = new NetworkAdministrationService(db);
    domains = new DomainAssignmentsService(db);
    nodeId = (
      await db.node.create({
        data: {
          name: 'Network overview ' + run,
          tokenHash: run,
          connectionHost: 'localhost',
        },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({
        data: { key: 'central-network-' + run, name: 'Network fixture' },
      })
    ).id;
    serviceId = (
      await db.service.create({
        data: { name: 'Network service ' + run, nodeId, categoryId },
      })
    ).id;
    await db.nodePortPool.createMany({
      data: [
        { nodeId, protocol: 'tcp', startPort: 25565, endPort: 25570 },
        { nodeId, protocol: 'udp', startPort: 25565, endPort: 25570 },
      ],
    });
    await db.servicePortAllocation.create({
      data: { nodeId, serviceId, protocol: 'tcp', hostPort: 25565 },
    });
    await db.nodePortReservation.createMany({
      data: [
        { nodeId, serviceId, protocol: 'tcp', hostPort: 25565 },
        { nodeId, serviceId, protocol: 'udp', hostPort: 25566 },
      ],
    });
    await db.serviceDomain.createMany({
      data: [
        {
          serviceId,
          hostname: run + '.example.com',
          kind: 'CUSTOM',
          challenge: 'fixture',
          status: 'ACTIVE',
        },
        {
          serviceId,
          hostname: 'old-' + run + '.example.com',
          kind: 'CUSTOM',
          challenge: 'fixture',
          status: 'RELEASED',
        },
      ],
    });
  });
  afterAll(async () => {
    try {
      if (serviceId) {
        await db.serviceDomain.deleteMany({ where: { serviceId } });
        await db.service.delete({ where: { id: serviceId } });
      }
      if (nodeId) await db.node.delete({ where: { id: nodeId } });
      if (categoryId)
        await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('returns summaries and connection metadata without node credentials', async () => {
    const result = await network.nodes({ nodeId });
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      connectionHost: 'localhost',
      pools: 2,
      primaryPorts: 1,
      reservations: 2,
    });
    expect(result.items[0]).not.toHaveProperty('tokenHash');
  });
  it('counts occupancy across both tables once per port and protocol', async () => {
    const result = await network.pools({ nodeId });
    expect(result.items).toHaveLength(2);
    expect(result.items.map((pool) => pool.usedPorts)).toEqual([1, 1]);
    expect(
      (await network.pools({ nodeId, protocol: 'udp' })).items.map(
        (pool) => pool.protocol,
      ),
    ).toEqual(['udp']);
    expect((await network.pools({ nodeId, page: '2' })).items).toEqual([]);
  });
  it('hides node identity without node permissions and excludes released domains by default', async () => {
    const hidden = await domains.list({ search: run }, false);
    expect(hidden.total).toBe(1);
    expect(hidden.items[0].node).toBeNull();
    expect(hidden.items[0].service.id).toBe(serviceId);
    expect(hidden.items[0].port).toBe(25565);
    await expect(domains.list({ nodeId }, false)).rejects.toThrow(
      'NETWORK_INVALID_INPUT',
    );
    const visible = await domains.list({ nodeId, status: 'RELEASED' }, true);
    expect(visible.total).toBe(1);
    expect(visible.items[0].node?.id).toBe(nodeId);
    expect(visible.items[0]).not.toHaveProperty('challenge');
    expect(visible.items[0]).not.toHaveProperty('providerRecords');
  });
  it('validates protocol and state filters before accessing lists', async () => {
    await expect(network.pools({ protocol: 'http' })).rejects.toThrow(
      'NETWORK_INVALID_INPUT',
    );
    await expect(domains.list({ status: 'arbitrary' }, true)).rejects.toThrow(
      'NETWORK_INVALID_INPUT',
    );
  });
});
