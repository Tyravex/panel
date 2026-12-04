import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ServicePresentationService } from '../service-presentation.service';
import { ServicesService } from '../../services.service';

const url = requireIntegrationDatabase();
describe('Service card link ownership and concurrent writes on PostgreSQL', () => {
  let db: PrismaService,
    presentation: ServicePresentationService,
    owner: number,
    other: number,
    id: string,
    category: string;
  const previous = process.env.DATABASE_URL,
    run = randomUUID();
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    presentation = new ServicePresentationService(db);
    owner = (
      await db.user.create({
        data: {
          username: 'links_owner_' + run,
          email: run + '@owner.test.invalid',
          password: 'fixture',
        },
      })
    ).id;
    other = (
      await db.user.create({
        data: {
          username: 'links_other_' + run,
          email: run + '@other.test.invalid',
          password: 'fixture',
        },
      })
    ).id;
    category = (
      await db.serviceCategory.create({
        data: { key: 'links_' + run, name: 'Links test' },
      })
    ).id;
    id = (
      await db.service.create({
        data: { name: 'Links fixture', userId: owner, categoryId: category },
      })
    ).id;
  });
  afterAll(async () => {
    try {
      await db.adminAuditLog.deleteMany({ where: { targetId: id } });
      await db.service.deleteMany({ where: { id } });
      await db.serviceCategory.deleteMany({ where: { id: category } });
      await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
    } finally {
      await db.$disconnect();
      process.env.DATABASE_URL = previous;
    }
  });
  it('starts with no links and enforces owner isolation', async () => {
    const initial = await presentation.read(owner, id);
    expect(initial.links).toEqual([]);
    await expect(presentation.read(other, id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      presentation.update(other, id, {
        expectedUpdatedAt: initial.updatedAt,
        links: [],
      }),
    ).rejects.toMatchObject({ status: 404 });
    const result = await presentation.update(owner, id, {
      expectedUpdatedAt: initial.updatedAt,
      links: [{ kind: 'panel', url: 'https://bot.example.com' }],
    });
    expect(result.links).toEqual([
      { kind: 'panel', url: 'https://bot.example.com/' },
    ]);
    expect((await presentation.read(owner, id)).links).toEqual(result.links);
    const listed = await new ServicesService(db).getUserServices(owner);
    expect(listed.find((service) => service.id === id)?.webLinks).toEqual(
      result.links,
    );
    expect(
      (await db.service.findUniqueOrThrow({ where: { id } })).installStatus,
    ).toBe('DRAFT');
  });
  it('allows only one concurrent save with the same revision and audits no URL values', async () => {
    const current = await presentation.read(owner, id);
    const results = await Promise.allSettled([
      presentation.update(owner, id, {
        expectedUpdatedAt: current.updatedAt,
        links: [{ kind: 'map', url: 'https://one.example.com' }],
      }),
      presentation.update(owner, id, {
        expectedUpdatedAt: current.updatedAt,
        links: [{ kind: 'map', url: 'https://two.example.com' }],
      }),
    ]);
    expect(results.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((row) => row.status === 'rejected')).toHaveLength(1);
    const audit = await db.adminAuditLog.findMany({ where: { targetId: id } });
    expect(JSON.stringify(audit)).not.toContain('example.com');
    expect(audit).toHaveLength(2);
  });
  it('rejects URL credentials and invalid direct SQL, and permits an administrative edit', async () => {
    const current = await presentation.read(owner, id);
    await expect(
      presentation.update(owner, id, {
        expectedUpdatedAt: current.updatedAt,
        links: [{ kind: 'panel', url: 'https://u:p@example.com' }],
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      db.$executeRaw`UPDATE "ServicePresentation" SET "links"='{}'::jsonb WHERE "serviceId"=${id}`,
    ).rejects.toThrow();
    const result = await presentation.update(
      other,
      id,
      { expectedUpdatedAt: current.updatedAt, links: [] },
      true,
    );
    expect(result.links).toEqual([]);
  });
});
