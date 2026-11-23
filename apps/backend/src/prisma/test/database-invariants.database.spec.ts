import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

describe('SQL invariants retained across modular Prisma schemas', () => {
  const prefix = `invariant_${randomUUID()}`;
  let prisma: PrismaService;
  beforeAll(async () => {
    if (requireIntegrationDatabase() !== process.env.DATABASE_URL)
      throw new Error('Isolated database required.');
    prisma = new PrismaService();
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.artworkChoice.deleteMany({ where: { targetKey: prefix } });
    await prisma.$disconnect();
  });

  it('enforces ArtworkChoice target checks and the enabled-default partial unique index', async () => {
    await expect(
      prisma.artworkChoice.create({
        data: { name: prefix, targetKind: 'INVALID_TARGET', targetKey: prefix },
      }),
    ).rejects.toBeDefined();
    await prisma.artworkChoice.create({
      data: {
        name: prefix,
        targetKind: 'CATEGORY',
        targetKey: prefix,
        isDefault: true,
        isEnabled: true,
      },
    });
    await expect(
      prisma.artworkChoice.create({
        data: {
          name: prefix,
          targetKind: 'CATEGORY',
          targetKey: prefix,
          isDefault: true,
          isEnabled: true,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.artworkChoice.create({
        data: {
          name: prefix,
          targetKind: 'CATEGORY',
          targetKey: prefix,
          isDefault: true,
          isEnabled: false,
        },
      }),
    ).resolves.toMatchObject({ isEnabled: false });
  });

  it('retains repository artwork targets introduced by later SQL migrations', async () => {
    await expect(
      prisma.artworkChoice.create({
        data: { name: prefix, targetKind: 'EGG_SOURCE', targetKey: prefix },
      }),
    ).resolves.toMatchObject({ targetKind: 'EGG_SOURCE' });
    await expect(
      prisma.artworkChoice.create({
        data: { name: prefix, targetKind: 'PROFILE_SOURCE', targetKey: prefix },
      }),
    ).resolves.toMatchObject({ targetKind: 'PROFILE_SOURCE' });
  });

  it('keeps scheduler, network and domain constraints present in the real database', async () => {
    const checks = await prisma.$queryRaw<
      { name: string }[]
    >`SELECT conname AS name FROM pg_constraint WHERE connamespace = 'public'::regnamespace`;
    const names = checks.map((row) => row.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'ServicePortAllocation_port_check',
        'NodePortPool_range_check',
        'ServiceDomain_kind_check',
      ]),
    );
    const indexes = await prisma.$queryRaw<
      { name: string; definition: string }[]
    >`SELECT indexname AS name, indexdef AS definition FROM pg_indexes WHERE schemaname = 'public'`;
    expect(
      indexes.find(
        (row) => row.name === 'ServiceScheduleRun_one_active_service',
      )?.definition,
    ).toContain('WHERE');
    expect(
      indexes.find((row) => row.name === 'ArtworkChoice_default_target')
        ?.definition,
    ).toContain('WHERE');
    expect(indexes.map((row) => row.name)).toEqual(
      expect.arrayContaining([
        'Notification_userId_createdAt_id_idx',
        'Notification_userId_id_idx',
      ]),
    );
  });

  it('does not put plugin-owned support tables into the core public schema', async () => {
    const rows = await prisma.$queryRaw<
      { name: string }[]
    >`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename ILIKE '%support%'`;
    expect(rows).toEqual([]);
  });

  it('uses the proposed indexes for chronological and cursor-based history on a realistic fixture', async () => {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(
          'CREATE TEMP TABLE notification_plan_fixture (LIKE "Notification" INCLUDING DEFAULTS) ON COMMIT DROP',
        );
        await tx.$executeRawUnsafe(`INSERT INTO notification_plan_fixture (id, content, read, "userId", "createdAt")
        SELECT number, repeat('x', 40), false, number % 100 + 1, CURRENT_TIMESTAMP - number * interval '1 minute' FROM generate_series(1, 20000) AS number`);
        await tx.$executeRawUnsafe('ANALYZE notification_plan_fixture');
        const before = await tx.$queryRawUnsafe<unknown>(
          'EXPLAIN (FORMAT JSON) SELECT id FROM notification_plan_fixture WHERE "userId" = 7 ORDER BY "createdAt" DESC, id DESC LIMIT 25',
        );
        expect(JSON.stringify(before)).toContain('Seq Scan');
        await tx.$executeRawUnsafe(
          'CREATE INDEX notification_fixture_time ON notification_plan_fixture ("userId", "createdAt", id)',
        );
        await tx.$executeRawUnsafe(
          'CREATE INDEX notification_fixture_cursor ON notification_plan_fixture ("userId", id)',
        );
        const chronological = await tx.$queryRawUnsafe<unknown>(
          'EXPLAIN (FORMAT JSON) SELECT id FROM notification_plan_fixture WHERE "userId" = 7 ORDER BY "createdAt" DESC, id DESC LIMIT 25',
        );
        const cursor = await tx.$queryRawUnsafe<unknown>(
          'EXPLAIN (FORMAT JSON) SELECT id FROM notification_plan_fixture WHERE "userId" = 7 AND id < 19000 ORDER BY id DESC LIMIT 25',
        );
        expect(JSON.stringify(chronological)).toContain(
          'notification_fixture_time',
        );
        expect(JSON.stringify(cursor)).toContain('notification_fixture_cursor');
      },
      { timeout: 15000 },
    );
  });
});
