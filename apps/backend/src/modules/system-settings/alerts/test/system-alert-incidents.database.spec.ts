import { randomUUID } from 'node:crypto';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { recordAlertObservation } from '../system-alert-incidents';

const databaseUrl = requireIntegrationDatabase();
describe('Administrative incidents across PostgreSQL workers', () => {
  const previousUrl = process.env.DATABASE_URL;
  const resourceId = `alert-fixture-${randomUUID()}`;
  const sourceKey = `diskLow:${resourceId}`;
  const config = {
    ...DEFAULT_CONFIGURATION.alerts,
    enabled: true,
    repeatIntervalMinutes: 5,
  };
  const observation = {
    event: 'diskLow' as const,
    resourceId,
    resourceName: 'Isolated alert fixture',
    unhealthy: true,
  };
  const opened = new Date();
  let first: PrismaService, second: PrismaService;
  let incidentId: string | undefined;
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    first = new PrismaService();
    second = new PrismaService();
    await Promise.all([first.$connect(), second.$connect()]);
    if (await first.systemAlertIncident.findUnique({ where: { sourceKey } }))
      throw new Error('Refusing to overwrite an existing incident');
  });
  afterAll(async () => {
    try {
      if (first && incidentId) {
        await first.systemTask.deleteMany({
          where: {
            dedupeKey: { startsWith: `system-incident:${incidentId}:` },
          },
        });
        await first.systemAlertIncident.deleteMany({
          where: { id: incidentId, sourceKey },
        });
      }
    } finally {
      await Promise.allSettled([first?.$disconnect(), second?.$disconnect()]);
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });
  it('atomically queues one OPEN and one recovery for concurrent observers with a durable reminder count', async () => {
    await Promise.all([
      recordAlertObservation(first, observation, config, opened),
      recordAlertObservation(second, observation, config, opened),
    ]);
    const initial = await first.systemAlertIncident.findUniqueOrThrow({
      where: { sourceKey },
    });
    incidentId = initial.id;
    expect(initial).toMatchObject({
      active: true,
      occurrenceCount: 2,
      revision: 1,
    });
    expect(
      await first.systemTask.count({
        where: { dedupeKey: { startsWith: `system-incident:${incidentId}:` } },
      }),
    ).toBe(1);
    await recordAlertObservation(
      second,
      observation,
      config,
      new Date(opened.getTime() + 5 * 60_000),
    );
    const recoveryAt = new Date(opened.getTime() + 6 * 60_000);
    await Promise.all([
      recordAlertObservation(
        first,
        { ...observation, unhealthy: false },
        config,
        recoveryAt,
      ),
      recordAlertObservation(
        second,
        { ...observation, unhealthy: false },
        config,
        recoveryAt,
      ),
    ]);
    expect(
      await first.systemAlertIncident.findUniqueOrThrow({
        where: { sourceKey },
      }),
    ).toMatchObject({
      active: false,
      occurrenceCount: 3,
      revision: 3,
      recoveredAt: recoveryAt,
    });
    const tasks = await first.systemTask.findMany({
      where: { dedupeKey: { startsWith: `system-incident:${incidentId}:` } },
      orderBy: { dedupeKey: 'asc' },
    });
    expect(
      tasks.map((task) => (task.payload as { transition: string }).transition),
    ).toEqual(['OPEN', 'REPEAT', 'RECOVERED']);
  });
  it('rolls back incident state when durable enqueue fails and ignores disabled observations', async () => {
    // Keep this test inside the active episode: a recovered incident now opens a new ID.
    await recordAlertObservation(
      first,
      observation,
      config,
      new Date(opened.getTime() + 10 * 60_000),
    );
    const before = await first.systemAlertIncident.findUniqueOrThrow({
      where: { sourceKey },
    });
    const previousId = incidentId!;
    incidentId = before.id;
    await first.systemTask.deleteMany({
      where: { dedupeKey: { startsWith: `system-incident:${previousId}:` } },
    });
    await first.systemAlertIncident.deleteMany({
      where: { id: previousId, active: false },
    });
    const dedupeKey = `system-incident:${incidentId}:${before.revision + 1}`;
    await first.systemTask.create({
      data: {
        kind: 'SYSTEM_ALERT',
        dedupeKey,
        payload: { test: 'owned conflict fixture' },
      },
    });
    await expect(
      recordAlertObservation(
        first,
        observation,
        config,
        new Date(opened.getTime() + 15 * 60_000),
      ),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(
      await first.systemAlertIncident.findUniqueOrThrow({
        where: { sourceKey },
      }),
    ).toEqual(before);
    await recordAlertObservation(first, observation, {
      ...config,
      enabled: false,
    });
    expect(
      await first.systemAlertIncident.findUniqueOrThrow({
        where: { sourceKey },
      }),
    ).toEqual(before);
  });
});
