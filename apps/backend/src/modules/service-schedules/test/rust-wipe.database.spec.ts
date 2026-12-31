import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

describe('Rust schedule SQL migration', () => {
  let db: PrismaService;
  let userId: number;
  let serviceId: string;
  let categoryId: string;
  const name = `rust_${randomUUID()}`;
  beforeAll(async () => {
    if (requireIntegrationDatabase() !== process.env.DATABASE_URL)
      throw Error('Isolated database required');
    db = new PrismaService();
    await db.$connect();
    userId = (
      await db.user.create({
        data: {
          username: name,
          email: `${name}@example.invalid`,
          password: 'not-a-login',
        },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({ data: { key: name, name } })
    ).id;
    serviceId = (
      await db.service.create({ data: { name, userId, categoryId } })
    ).id;
  });
  afterAll(async () => {
    if (serviceId) await db.service.delete({ where: { id: serviceId } });
    if (categoryId)
      await db.serviceCategory.delete({ where: { id: categoryId } });
    if (userId) await db.user.delete({ where: { id: userId } });
    await db?.$disconnect();
  });
  it('accepts both explicit wipe scopes without enabling a rule, preserves legacy actions and rejects unknown actions', async () => {
    const baseline = {
      serviceId,
      ownerId: userId,
      name,
      cadence: 'DAILY',
      timezone: 'UTC',
      time: '04:00',
      days: [],
      enabled: false,
    };
    for (const action of [
      'RESTART',
      'STOP',
      'BACKUP',
      'RUST_WIPE_MAP',
      'RUST_WIPE_ALL',
    ]) {
      await expect(
        db.serviceSchedule.create({
          data: {
            ...baseline,
            action,
            stopForBackup: action.startsWith('RUST_'),
          },
        }),
      ).resolves.toMatchObject({ action, enabled: false, nextRunAt: null });
    }
    await expect(
      db.serviceSchedule.create({
        data: { ...baseline, action: 'RUN_ARBITRARY_SCRIPT' },
      }),
    ).rejects.toBeDefined();
    expect(
      await db.serviceSchedule.count({ where: { serviceId, enabled: true } }),
    ).toBe(0);
    expect(await db.serviceScheduleRun.count({ where: { serviceId } })).toBe(0);
  });
});
