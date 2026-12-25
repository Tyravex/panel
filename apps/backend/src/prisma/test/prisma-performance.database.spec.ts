import { PrismaService } from '../prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { randomUUID } from 'node:crypto';

describe('Real PostgreSQL pool and query measurements', () => {
  let prisma: PrismaService;
  const previousMax = process.env.DATABASE_POOL_MAX;
  const previousTimeout = process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS;

  beforeAll(async () => {
    const url = requireIntegrationDatabase();
    if (process.env.DATABASE_URL !== url)
      throw new Error('A disposable test database is required.');
    process.env.DATABASE_POOL_MAX = '1';
    // A real connection must tolerate shared CI runner startup latency.
    process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS = '5000';
    prisma = new PrismaService();
    await prisma.onModuleInit();
  });
  afterAll(async () => {
    await prisma?.onModuleDestroy();
    if (previousMax === undefined) delete process.env.DATABASE_POOL_MAX;
    else process.env.DATABASE_POOL_MAX = previousMax;
    if (previousTimeout === undefined)
      delete process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS;
    else process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS = previousTimeout;
  });

  it('measures actual queries without retaining SQL or parameter values', async () => {
    const before = prisma.getPerformanceSnapshot().queries.count;
    const marker = 'private-query-parameter-never-persisted-in-metrics';
    await prisma.$queryRaw`SELECT ${marker}::text AS marker FROM pg_sleep(0.02)`;
    const result = prisma.getPerformanceSnapshot();
    expect(result.queries.count).toBeGreaterThan(before);
    expect(result.queries.maxMs).toBeGreaterThanOrEqual(15);
    expect(JSON.stringify(result)).not.toMatch(
      /SELECT|pg_sleep|private-query-parameter/,
    );
    expect(result.pool).toMatchObject({
      max: 1,
      total: 1,
      idle: 1,
      waiting: 0,
    });
  });

  it('loads several relations in a transaction without queueing concurrent driver queries', async () => {
    const marker = randomUUID();
    const account = await prisma.user.create({
      data: {
        username: `relation_${marker}`,
        email: `${marker}@example.invalid`,
        password: 'fixture-hash-only',
      },
    });
    const warnings: string[] = [];
    const observe = (warning: Error) => {
      warnings.push(warning.message);
    };
    process.on('warning', observe);
    try {
      const loaded = await prisma.$transaction((tx) =>
        tx.user.findUniqueOrThrow({
          where: { id: account.id },
          include: { roles: true, sessions: true, services: true },
        }),
      );
      expect(loaded).toMatchObject({
        id: account.id,
        roles: [],
        sessions: [],
        services: [],
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(
        warnings.filter((message) =>
          message.includes('client is already executing'),
        ),
      ).toEqual([]);
    } finally {
      process.removeListener('warning', observe);
      await prisma.user.delete({ where: { id: account.id } });
    }
  });

  it('exposes pool pressure and times out waiting callers without exceeding the limit', async () => {
    let acquired!: () => void;
    const ready = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const occupied = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 AS value`;
        acquired();
        // Hold the real pool slot until the waiting caller reaches its timeout.
        await held;
      },
      { timeout: 15000 },
    );
    try {
      await Promise.race([ready, occupied]);
      const blocked = prisma.$queryRaw`SELECT 2 AS value`.then(
        () => null,
        (error) => error as unknown,
      );
      const deadline = Date.now() + 2000;
      while (
        prisma.getPerformanceSnapshot().pool.waiting !== 1 &&
        Date.now() < deadline
      )
        await new Promise((resolve) => setTimeout(resolve, 10));
      expect(prisma.getPerformanceSnapshot().pool).toMatchObject({
        total: 1,
        idle: 0,
        waiting: 1,
      });
      expect(await blocked).toBeInstanceOf(Error);
    } finally {
      release();
      await occupied;
    }
    expect(prisma.getPerformanceSnapshot().pool).toMatchObject({
      total: 1,
      idle: 1,
      waiting: 0,
    });
  }, 20000);
});
