import { testMatch } from '@/common/test/matchers';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { PanelInstallationRepository } from '../execution/installation.repository';
import { PanelUpdateLock } from '../execution/update-lock';

const databaseUrl = requireIntegrationDatabase();
describe('Installer receipts and migration constraints', () => {
  let db: PrismaService;
  const previous = process.env.DATABASE_URL;
  const ids: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    db = new PrismaService();
    await db.$connect();
  });
  afterAll(async () => {
    try {
      await db.adminAuditLog.deleteMany({ where: { targetId: { in: ids } } });
      await db.systemTask.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('admits only one concurrent updater and preserves the lock for unknown outcomes', async () => {
    const repository = new PanelInstallationRepository(db),
      lock = new PanelUpdateLock(db);
    const results = await Promise.allSettled([
      repository.enqueue('INSTALL', '1.0.1', {}),
      repository.enqueue('INSTALL', '1.0.1', {}),
    ]);
    const accepted = results.filter((result) => result.status === 'fulfilled');
    expect(accepted).toHaveLength(1);
    const id = (accepted[0] as PromiseFulfilledResult<{ id: string }>).value.id;
    ids.push(id);
    await db.systemTask.update({
      where: { id },
      data: { status: 'UPDATE_UNKNOWN' },
    });
    expect(await lock.busy()).toBe(true);
    await expect(repository.enqueue('DOWNLOAD', '1.0.1', {})).rejects.toThrow(
      'UPDATE_ALREADY_ACTIVE',
    );
    expect(
      await db.systemTask.findFirst({
        where: { id, status: { in: ['PENDING', 'RUNNING'] } },
      }),
    ).toBeNull();
    await db.systemTask.update({
      where: { id },
      data: { status: 'UPDATE_FAILED' },
    });
    lock.clear();
    expect(await lock.busy()).toBe(false);
  });
  it('rejects updater rows using ordinary worker states without affecting normal backup rows', async () => {
    await expect(
      db.systemTask.create({
        data: {
          id: randomUUID(),
          kind: 'PANEL_UPDATE',
          status: 'PENDING',
          payload: {},
        },
      }),
    ).rejects.toThrow();
    const id = randomUUID();
    ids.push(id);
    await db.systemTask.create({
      data: { id, kind: 'PANEL_BACKUP', status: 'PENDING', payload: {} },
    });
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id } })).status,
    ).toBe('PENDING');
  });
  it('retains verified progress after repository recreation and rejects replay of an approved plan', async () => {
    const repository = new PanelInstallationRepository(db),
      dedupe = `test-update:${randomUUID()}`;
    const row = await repository.enqueue(
      'INSTALL',
      '1.0.2',
      {},
      undefined,
      dedupe,
    );
    ids.push(row.id);
    await db.systemTask.update({
      where: { id: row.id },
      data: {
        status: 'UPDATE_DONE',
        finishedAt: new Date(),
        result: {
          phase: 'SUCCEEDED',
          progress: 100,
          events: [{ phase: 'HEALTHCHECK', at: Date.now(), level: 'success' }],
          outcome: {
            version: '1.0.2',
            commit: 'a'.repeat(40),
            healthVerified: true,
          },
        },
      },
    });
    const saved = (await new PanelInstallationRepository(db).list()).find(
      (item) => item.id === row.id,
    );
    expect(saved).toMatchObject({
      status: 'SUCCEEDED',
      healthVerified: true,
      verifiedCommit: 'a'.repeat(40),
      completedStages: testMatch.arrayContaining(['health', 'restart']),
    });
    await expect(
      repository.enqueue('INSTALL', '1.0.2', {}, undefined, dedupe),
    ).rejects.toThrow('UPDATE_ALREADY_REQUESTED');
  });
});
