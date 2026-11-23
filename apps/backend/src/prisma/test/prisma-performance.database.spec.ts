import { PrismaService } from '../prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

describe('Real PostgreSQL pool and query measurements', () => {
  let prisma: PrismaService;
  const previousMax = process.env.DATABASE_POOL_MAX;
  const previousTimeout = process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS;

  beforeAll(async () => {
    const url = requireIntegrationDatabase();
    if (process.env.DATABASE_URL !== url)
      throw new Error('A disposable test database is required.');
    process.env.DATABASE_POOL_MAX = '1';
    process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MS = '100';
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

  it('exposes pool pressure and times out waiting callers without exceeding the limit', async () => {
    let acquired!: () => void;
    const ready = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const occupied = prisma.$transaction(async (tx) => {
      acquired();
      await tx.$queryRaw`SELECT 1 AS value FROM pg_sleep(0.35)`;
    });
    await ready;
    const blocked = prisma.$queryRaw`SELECT 2 AS value`.then(
      () => null,
      (error) => error as unknown,
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(prisma.getPerformanceSnapshot().pool).toMatchObject({
      total: 1,
      idle: 0,
      waiting: 1,
    });
    expect(await blocked).toBeInstanceOf(Error);
    await occupied;
    expect(prisma.getPerformanceSnapshot().pool).toMatchObject({
      total: 1,
      idle: 1,
      waiting: 0,
    });
  });
});
