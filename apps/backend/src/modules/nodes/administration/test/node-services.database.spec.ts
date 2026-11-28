import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NodeServicesService } from '../node-services.service';

const url = requireIntegrationDatabase();
describe('node-scoped service listing on isolated PostgreSQL', () => {
  const marker = randomUUID(),
    previous = process.env.DATABASE_URL;
  let db: PrismaService, nodeId: string, otherId: string, categoryId: string;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    nodeId = (
      await db.node.create({ data: { name: marker, tokenHash: marker } })
    ).id;
    otherId = (
      await db.node.create({
        data: { name: marker + '-other', tokenHash: marker + '-other' },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({ data: { key: marker, name: marker } })
    ).id;
    await db.service.createMany({
      data: Array.from({ length: 23 }, (_, index) => ({
        name: 'Service ' + String(index).padStart(2, '0'),
        nodeId,
        categoryId,
        installStatus:
          index === 0 ? ('INSTALLED' as const) : ('DRAFT' as const),
      })),
    });
    await db.service.create({
      data: { name: 'Another node service', nodeId: otherId, categoryId },
    });
  });
  afterAll(async () => {
    try {
      await db.service.deleteMany({
        where: { nodeId: { in: [nodeId, otherId] } },
      });
      await db.node.deleteMany({ where: { id: { in: [nodeId, otherId] } } });
      await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('paginates within the selected node and returns only the public projection', async () => {
    const list = new NodeServicesService(db);
    const first = await list.list(nodeId, {}),
      second = await list.list(nodeId, { page: '2' });
    expect(first.total).toBe(23);
    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(3);
    expect(
      new Set([...first.items, ...second.items].map((row) => row.id)).size,
    ).toBe(23);
    const { id, ...details } = first.items[0];
    expect(id.length).toBeGreaterThan(0);
    expect(details).toEqual({
      name: 'Service 00',
      installStatus: 'INSTALLED',
      egg: null,
      connectionAddress: null,
      ports: [],
    });
    expect(first.items.some((row) => row.name === 'Another node service')).toBe(
      false,
    );
  });
  it('filters installation status, name and ID without leaking another node’s rows', async () => {
    const list = new NodeServicesService(db);
    const installed = await list.list(nodeId, { status: 'INSTALLED' });
    expect(installed.items.map((row) => row.name)).toEqual(['Service 00']);
    expect(
      (await list.list(nodeId, { search: 'Service 22' })).items,
    ).toHaveLength(1);
    expect(
      (await list.list(nodeId, { search: installed.items[0].id })).total,
    ).toBe(1);
    expect((await list.list(nodeId, { search: 'Another node' })).total).toBe(0);
  });
  it('rejects malformed pagination and unknown nodes', async () => {
    const list = new NodeServicesService(db);
    for (const input of [
      { page: '-1' },
      { page: '1e2' },
      { page: ['1'] },
      { status: 'RUNNING' },
      { search: 'x'.repeat(101) },
      { nodeId: otherId },
    ])
      await expect(list.list(nodeId, input)).rejects.toThrow(
        'NODE_SERVICES_INVALID_QUERY',
      );
    await expect(list.list('missing', {})).rejects.toThrow(
      'NETWORK_NODE_NOT_FOUND',
    );
  });
});
