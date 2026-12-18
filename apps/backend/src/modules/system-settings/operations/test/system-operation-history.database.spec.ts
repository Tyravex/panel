import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { ConfigurationRepository } from '../../configuration/configuration.repository';
import { SystemOperationHistoryService } from '../system-operation-history.service';
import { SystemTaskRepository } from '../system-task.repository';
import { SystemTaskWorker } from '../system-task.worker';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';

const database = requireIntegrationDatabase();
describe('Operation history and private alert delivery on isolated PostgreSQL', () => {
  let db: PrismaService,
    history: SystemOperationHistoryService,
    tasks: SystemTaskRepository;
  const ids: string[] = [],
    users: number[] = [];
  const marker = randomUUID(),
    previous = process.env.DATABASE_URL;
  let testRoleId: string;
  beforeAll(async () => {
    process.env.DATABASE_URL = database;
    db = new PrismaService();
    await db.$connect();
    history = new SystemOperationHistoryService(db);
    tasks = new SystemTaskRepository(db);
    if (
      await db.systemTask.count({
        where: { status: { in: ['PENDING', 'RUNNING'] } },
      })
    )
      throw new Error('Unrelated active work in test database');
    for (const label of ['initiator', 'other'])
      users.push(
        (
          await db.user.create({
            data: {
              username: `operation_${label}_${marker}`,
              email: `${label}_${marker}@test.invalid`,
              password: 'unused-test-fixture',
            },
          })
        ).id,
      );
    testRoleId = (
      await db.role.create({
        data: {
          name: `operation_test_${marker}`,
          permissions: {
            connectOrCreate: ['system:read', 'system:manage'].map((name) => ({
              where: { name },
              create: { name },
            })),
          },
          users: { create: { userId: users[0] } },
        },
      })
    ).id;
  });
  afterAll(async () => {
    try {
      await db.notification.deleteMany({ where: { userId: { in: users } } });
      await db.systemTask.deleteMany({ where: { id: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
      await db.role.deleteMany({ where: { id: testRoleId } });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('paginates deterministically and scopes totals/results without private mail or backup payloads', async () => {
    const initial = await history.list(['mail:read'], {
      kind: 'MAIL_TEST',
      status: 'SUCCEEDED',
    });
    const mailIds = Array.from({ length: 31 }, () => randomUUID())
      .sort()
      .reverse();
    ids.push(...mailIds);
    await db.systemTask.createMany({
      data: mailIds.map((id) => ({
        id,
        kind: 'MAIL_TEST',
        status: 'SUCCEEDED',
        createdAt: new Date('2100-01-01'),
        finishedAt: new Date('2100-01-01'),
        payload: { email: 'private@example.invalid', password: 'hidden' },
        encryptedPayload: 'encrypted-private-fixture',
        result: { delivered: true, token: 'hidden' },
      })),
    });
    const backupId = randomUUID();
    ids.push(backupId);
    await db.systemTask.create({
      data: {
        id: backupId,
        kind: 'PANEL_BACKUP',
        status: 'SUCCEEDED',
        createdAt: new Date('2100-01-02'),
        payload: { source: 'automatic', privatePath: '/private/archive' },
        result: {
          bytes: 42,
          sha256: 'a'.repeat(64),
          file: '/private/archive',
          password: 'hidden',
        },
      },
    });
    const first = await history.list(['mail:read'], {
      kind: 'MAIL_TEST',
      status: 'SUCCEEDED',
    });
    const second = await history.list(['mail:read'], {
      kind: 'MAIL_TEST',
      status: 'SUCCEEDED',
      page: 2,
    });
    expect(first.total).toBe(initial.total + 31);
    expect(first.items.map((item) => item.id)).toEqual(mailIds.slice(0, 25));
    expect(second.items.slice(0, 6).map((item) => item.id)).toEqual(
      mailIds.slice(25),
    );
    expect(JSON.stringify(first)).not.toMatch(
      /hidden|private@example|encrypted-private|payload|token/,
    );
    const backups = await history.list(['backup:read'], {
      kind: 'PANEL_BACKUP',
    });
    const backup = backups.items.find((item) => item.id === backupId);
    expect(backup?.result).toEqual({ bytes: 42, sha256: 'a'.repeat(64) });
    expect(backup?.source).toBe('automatic');
    expect(JSON.stringify(backups)).not.toContain('/private/archive');
    await expect(
      history.list(['system:read'], { kind: 'MAIL_TEST' }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('deduplicates simultaneous tests and the worker sends only to their initiator while global alerts stay unchanged', async () => {
    const configuration = await db.systemConfiguration.findUnique({
      where: { section: 'alerts' },
    });
    const dedupeKey = `system-alert-test:${users[0]}:${marker}`;
    const results = await Promise.all([
      tasks.enqueue(
        'SYSTEM_ALERT',
        { event: 'SYSTEM_ALERT_TEST', test: true },
        { actor: { id: users[0], username: 'initiator' }, dedupeKey },
      ),
      tasks.enqueue(
        'SYSTEM_ALERT',
        { event: 'SYSTEM_ALERT_TEST', test: true },
        { actor: { id: users[0], username: 'initiator' }, dedupeKey },
      ),
    ]);
    expect(results[0].id).toBe(results[1].id);
    ids.push(results[0].id);
    const notifications = new NotificationsService(db),
      sendToUser = jest.fn<
        ReturnType<NotificationsGateway['sendToUser']>,
        Parameters<NotificationsGateway['sendToUser']>
      >();
    const read = jest.fn().mockResolvedValue({
      value: { enabled: false, historyRetentionDays: 0 },
    });
    const worker = new SystemTaskWorker(
      db,
      tasks,
      { read } as unknown as ConfigurationRepository,
      {} as never,
      {} as never,
      {} as never,
      notifications,
      { sendToUser } as never,
    );
    try {
      await worker.tick();
      let state: string | undefined;
      for (let attempt = 0; attempt < 100; attempt++) {
        state = (
          await db.systemTask.findUniqueOrThrow({
            where: { id: results[0].id },
          })
        ).status;
        if (state === 'SUCCEEDED' || state === 'FAILED') break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(state).toBe('SUCCEEDED');
      expect(sendToUser).toHaveBeenCalledTimes(1);
      expect(sendToUser.mock.calls[0][0]).toBe(users[0]);
      expect(await db.notification.count({ where: { userId: users[0] } })).toBe(
        1,
      );
      expect(await db.notification.count({ where: { userId: users[1] } })).toBe(
        0,
      );
      expect(
        await db.systemConfiguration.findUnique({
          where: { section: 'alerts' },
        }),
      ).toEqual(configuration);
      const visible = await history.list(['system:read'], {
        kind: 'SYSTEM_ALERT',
      });
      expect(
        visible.items.find((item) => item.id === results[0].id),
      ).toMatchObject({ status: 'SUCCEEDED', result: { delivered: true } });
    } finally {
      await worker.onModuleDestroy();
    }
  });
});
