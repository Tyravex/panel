import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ConfigurationRepository } from '../../configuration/configuration.repository';
import { SystemTaskRepository } from '../system-task.repository';
import { SystemTaskWorker } from '../system-task.worker';

const databaseUrl = requireIntegrationDatabase();
describe('Durable system queue concurrency', () => {
  let db: PrismaService, tasks: SystemTaskRepository;
  const ids: string[] = [],
    previous = process.env.DATABASE_URL;
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    db = new PrismaService();
    await db.$connect();
    tasks = new SystemTaskRepository(db);
    if (
      await db.systemTask.count({
        where: { status: { in: ['PENDING', 'RUNNING'] } },
      })
    )
      throw new Error('Refusing unrelated active system tasks.');
  });
  afterAll(async () => {
    try {
      await db.adminAuditLog.deleteMany({
        where: { targetId: { in: ids }, action: 'PANEL_BACKUP_CREATED' },
      });
      await db.systemTask.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('admits one backup under concurrent requests and returns the same scheduled task on repeated enqueue', async () => {
    const key = 'queue-test:' + randomUUID();
    const results = await Promise.allSettled([
      tasks.enqueue('PANEL_BACKUP', {}, { dedupeKey: key }),
      tasks.enqueue('PANEL_BACKUP', {}),
    ]);
    const fulfilled = results.filter(
      (
        result,
      ): result is PromiseFulfilledResult<{ id: string; status: string }> =>
        result.status === 'fulfilled',
    );
    ids.push(...fulfilled.map((result) => result.value.id));
    expect(fulfilled).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const first = fulfilled[0].value;
    const row = await db.systemTask.findUniqueOrThrow({
      where: { id: first.id },
    });
    if (row.dedupeKey)
      expect(
        await tasks.enqueue('PANEL_BACKUP', {}, { dedupeKey: key }),
      ).toEqual(first);
    await db.systemTask.update({
      where: { id: first.id },
      data: { status: 'FAILED', finishedAt: new Date() },
    });
  });
  it('claims a task on one worker, completes it once and fails an expired lease without replaying it', async () => {
    const task = await tasks.enqueue('PANEL_BACKUP', {});
    ids.push(task.id);
    let finish!: (result: { bytes: number; sha256: string }) => void;
    const create = jest.fn(
      () =>
        new Promise<{ bytes: number; sha256: string }>((accept) => {
          finish = accept;
        }),
    );
    const store = {
      create,
      remove: jest.fn(),
      readiness: () => Promise.resolve({ ready: true }),
    };
    const config = new ConfigurationRepository(db);
    const worker = () =>
      new SystemTaskWorker(
        db,
        tasks,
        config,
        {} as never,
        {} as never,
        store as never,
        {} as never,
        {} as never,
      );
    const first = worker(),
      second = worker();
    try {
      await first.tick();
      await second.tick();
      expect(create).toHaveBeenCalledTimes(1);
      finish({ bytes: 123, sha256: 'f'.repeat(64) });
      let status = '';
      for (let count = 0; count < 100; count++) {
        status = (
          await db.systemTask.findUniqueOrThrow({ where: { id: task.id } })
        ).status;
        if (status === 'SUCCEEDED') break;
        await new Promise((accept) => setTimeout(accept, 10));
      }
      expect(status).toBe('SUCCEEDED');
      const expired = await tasks.enqueue('PANEL_BACKUP', {});
      ids.push(expired.id);
      await db.systemTask.update({
        where: { id: expired.id },
        data: {
          status: 'RUNNING',
          workerId: 'expired-test-worker',
          leaseUntil: new Date(Date.now() - 10000),
        },
      });
      await second.tick();
      expect(create).toHaveBeenCalledTimes(1);
      expect(
        await db.systemTask.findUniqueOrThrow({ where: { id: expired.id } }),
      ).toMatchObject({
        status: 'FAILED',
        errorCode: 'SYSTEM_TASK_INTERRUPTED',
      });
    } finally {
      await first.onModuleDestroy();
      await second.onModuleDestroy();
    }
  });
});
