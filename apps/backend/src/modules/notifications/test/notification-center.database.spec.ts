import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationsService } from '../notifications.service';
import { NotificationPreferencesService } from '../notification-preferences.service';
import { NotificationEmailService } from '../delivery/notification-email.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import { PanelMailService } from '@/modules/system-settings/mail/panel-mail.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';

const databaseUrl = requireIntegrationDatabase();
describe('Notification center additive migration and concurrency', () => {
  let prisma: PrismaService;
  let userId: number;
  const schema = 'notification_upgrade_' + randomUUID().replaceAll('-', '');
  const client = new Client({ connectionString: databaseUrl });
  beforeAll(async () => {
    await client.connect();
    prisma = new PrismaService();
    await prisma.$connect();
    const id = randomUUID();
    userId = (
      await prisma.user.create({
        data: {
          username: 'notice_' + id,
          email: id + '@example.invalid',
          password: 'isolated-test-only',
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (userId) {
      await prisma.systemTask.deleteMany({
        where: { actorId: userId, kind: 'NOTIFICATION_EMAIL' },
      });
      await prisma.notification.deleteMany({ where: { userId } });
      await prisma.notificationPreference.deleteMany({ where: { userId } });
      await prisma.panelSetting.deleteMany({
        where: { key: `user:${userId}:notifications:success` },
      });
      await prisma.user.delete({ where: { id: userId } });
    }
    await prisma?.$disconnect();
    if (!/^notification_upgrade_[a-f0-9]{32}$/.test(schema))
      throw new Error('Unsafe test schema cleanup');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
  });
  it('backfills known events while preserving old IDs, content, read markers and timestamps', async () => {
    await client.query(
      `CREATE SCHEMA "${schema}"; CREATE TABLE "${schema}"."User"("id" INTEGER PRIMARY KEY); CREATE TABLE "${schema}"."Service"("id" TEXT PRIMARY KEY); INSERT INTO "${schema}"."User" VALUES(7); CREATE TABLE "${schema}"."Notification"("id" SERIAL PRIMARY KEY,"content" TEXT NOT NULL,"read" BOOLEAN NOT NULL DEFAULT FALSE,"userId" INTEGER NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL)`,
    );
    const contents = [
      'tyravex:system:v1:' +
        JSON.stringify({
          event: 'nodeOffline',
          resourceId: 'node-1',
          resourceName: 'Node',
        }),
      'tyravex:system:v1:{broken',
      'Service schedule BACKUP: COMPLETED (service-1).',
      'Installation requested for service service-2. Waiting for execution.',
      'Plain account message',
    ];
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    for (const content of contents)
      await client.query(
        `INSERT INTO "${schema}"."Notification"("content","read","userId","createdAt") VALUES($1,TRUE,7,$2)`,
        [content, createdAt],
      );
    let sql = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261218020000_notification_center/migration.sql',
      ),
      'utf8',
    );
    for (const table of [
      'Notification',
      'NotificationPreference',
      'User',
      'Service',
    ])
      sql = sql.replaceAll(`"${table}"`, `"${schema}"."${table}"`);
    await client.query(sql);
    const rows = (
      await client.query<{
        id: number;
        content: string;
        read: boolean;
        createdAt: Date;
        lastOccurredAt: Date;
        audience: string;
        category: string;
        severity: string;
        resourceId: string | null;
      }>(`SELECT * FROM "${schema}"."Notification" ORDER BY "id"`)
    ).rows;
    rows.forEach((row, index) => {
      expect(row.id).toBe(index + 1);
      expect(row.content).toBe(contents[index]);
      expect(row.read).toBe(true);
      expect(row.createdAt).toEqual(createdAt);
      expect(row.lastOccurredAt).toEqual(createdAt);
    });
    expect(rows[0]).toMatchObject({
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      severity: 'error',
      resourceId: 'node-1',
    });
    expect(rows[1]).toMatchObject({
      audience: 'PERSONAL',
      category: 'GENERAL',
    });
    expect(rows[2]).toMatchObject({
      audience: 'PERSONAL',
      category: 'BACKUP',
      severity: 'success',
      resourceId: 'service-1',
    });
    expect(rows[3]).toMatchObject({
      category: 'SERVICE',
      resourceId: 'service-2',
    });
    await expect(
      client.query(
        `INSERT INTO "${schema}"."NotificationPreference"("id","userId","scopeKey","value","updatedAt") VALUES('invalid',7,'account','{"channels":{"webhook":true}}',NOW())`,
      ),
    ).rejects.toThrow();
  });
  it('coalesces concurrent unresolved events without losing occurrences and starts a new row after recovery', async () => {
    const service = new NotificationsService(prisma);
    const options = {
      audience: 'PERSONAL' as const,
      category: 'SECURITY' as const,
      severity: 'warning' as const,
      dedupeKey: 'test:' + randomUUID(),
      dedupeWindowMs: 60000,
    };
    const rows = await Promise.all(
      Array.from({ length: 8 }, () =>
        service.create(userId, 'Security event', options),
      ),
    );
    expect(new Set(rows.map((row) => row.id)).size).toBe(1);
    const row = await prisma.notification.findUniqueOrThrow({
      where: { id: rows[0].id },
    });
    expect(row.occurrences).toBe(8);
    expect(row.category).toBe('SECURITY');
    await prisma.notification.update({
      where: { id: row.id },
      data: { resolvedAt: new Date() },
    });
    const next = await service.create(userId, 'Security event', options);
    expect(next.id).not.toBe(row.id);
  });
  it('creates a fresh serious occurrence only after reading while retaining earlier receipts', async () => {
    const notifications = new NotificationsService(prisma);
    const options = {
      audience: 'PERSONAL' as const,
      category: 'SECURITY' as const,
      severity: 'error' as const,
      dedupeKey: `read-error:${randomUUID()}`,
      dedupeWindowMs: 60000,
    };
    const first = await notifications.create(userId, 'First error', options);
    await prisma.notification.update({
      where: { id: first.id },
      data: { read: true },
    });
    const repeated = await Promise.all(
      Array.from({ length: 5 }, () =>
        notifications.create(userId, 'Repeated error', options),
      ),
    );
    expect(new Set(repeated.map((row) => row.id)).size).toBe(1);
    expect(repeated[0].id).not.toBe(first.id);
    expect(repeated.every((row) => !row.read)).toBe(true);
    expect(
      await prisma.notification.findUniqueOrThrow({ where: { id: first.id } }),
    ).toMatchObject({
      read: true,
      content: 'First error',
      supersededById: repeated[0].id,
    });
    expect(
      await prisma.notification.count({
        where: { userId, dedupeKey: options.dedupeKey },
      }),
    ).toBe(2);
  });
  it('does not renew a read error when the same durable event task is retried', async () => {
    const notifications = new NotificationsService(prisma);
    const options = {
      severity: 'critical' as const,
      dedupeKey: `read-event:${randomUUID()}`,
      dedupeBehavior: 'event' as const,
      sourceRevision: 1,
    };
    const first = await notifications.create(userId, 'First event', options);
    await prisma.notification.update({
      where: { id: first.id },
      data: { read: true },
    });
    const retry = await notifications.create(userId, 'Retry', options);
    expect(retry.id).toBe(first.id);
    expect(retry.read).toBe(true);
    const later = await notifications.create(userId, 'Later event revision', {
      ...options,
      sourceRevision: 2,
    });
    expect(later.id).not.toBe(first.id);
    expect(later.read).toBe(false);
    expect(
      await prisma.notification.count({
        where: { userId, dedupeKey: options.dedupeKey },
      }),
    ).toBe(2);
  });
  it('preserves reset receipts when the email delivery kind is added', async () => {
    await prisma.$transaction(async (tx) => {
      const reset = await tx.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'PANEL_RESET',
          status: 'RESET_READY',
          payload: { fixture: true },
        },
      });
      const email = await tx.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'NOTIFICATION_EMAIL',
          status: 'PENDING',
        },
      });
      const update = await tx.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'PANEL_UPDATE',
          status: 'UPDATE_PENDING',
        },
      });
      expect(reset.kind).toBe('PANEL_RESET');
      expect(email.kind).toBe('NOTIFICATION_EMAIL');
      expect(update.kind).toBe('PANEL_UPDATE');
      await tx.systemTask.deleteMany({
        where: { id: { in: [reset.id, email.id, update.id] } },
      });
    });
    await expect(
      prisma.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'PANEL_RESET',
          status: 'PENDING',
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'PANEL_UPDATE',
          status: 'PENDING',
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.systemTask.create({
        data: {
          id: randomUUID(),
          actorId: userId,
          kind: 'NOTIFICATION_EMAIL',
          status: 'RESET_READY',
        },
      }),
    ).rejects.toThrow();
  });
  it('keeps the legacy show-success preference and rejects concurrent stale revisions', async () => {
    await prisma.panelSetting.upsert({
      where: { key: `user:${userId}:notifications:success` },
      create: {
        key: `user:${userId}:notifications:success`,
        booleanValue: false,
      },
      update: { booleanValue: false },
    });
    const preferences = new NotificationPreferencesService(prisma);
    expect((await preferences.get(userId)).showSuccess).toBe(false);
    const writes = await Promise.allSettled([
      preferences.save(userId, {
        expectedVersion: 0,
        channels: { toast: false },
      }),
      preferences.save(userId, {
        expectedVersion: 0,
        channels: { sound: true },
      }),
    ]);
    expect(writes.filter((row) => row.status === 'fulfilled')).toHaveLength(1);
    expect(writes.filter((row) => row.status === 'rejected')).toHaveLength(1);
    expect((await preferences.get(userId)).showSuccess).toBe(false);
  });
  it('creates an encrypted email outbox atomically and rolls it back with a failed event transaction', async () => {
    const previousKey = process.env.PANEL_SECURITY_KEY;
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 7).toString('base64');
    try {
      const prefs = new NotificationPreferencesService(prisma);
      await prefs.save(userId, { channels: { email: true } });
      const tasks = new SystemTaskRepository(prisma);
      const email = new NotificationEmailService(
        prisma,
        prefs,
        tasks,
        new PanelMailService(new ConfigurationRepository(prisma)),
      );
      const service = new NotificationsService(prisma, prefs, email);
      const event = await service.create(userId, 'Account security notice', {
        category: 'SECURITY',
        severity: 'warning',
      });
      const task = await prisma.systemTask.findUniqueOrThrow({
        where: { dedupeKey: `notification-email:${event.id}:delivery:1` },
      });
      expect(task.encryptedPayload).not.toContain('notificationId');
      expect(
        JSON.parse(
          decryptSecuritySecret(
            task.encryptedPayload!,
            `system-task:${task.id}`,
          ),
        ) as unknown,
      ).toEqual({
        userId,
        notificationId: event.id,
        occurrences: 1,
        deliveryRevision: 1,
      });
      const notificationsBefore = await prisma.notification.count({
        where: { userId },
      });
      const tasksBefore = await prisma.systemTask.count({
        where: { actorId: userId, kind: 'NOTIFICATION_EMAIL' },
      });
      const broken = new NotificationsService(prisma, prefs, {
        async enqueue(notification, tx) {
          await tasks.enqueueNotificationEmail(tx, {
            userId,
            notificationId: notification.id,
            occurrences: 1,
          });
          throw new Error('test-outbox-abort');
        },
      });
      await expect(broken.create(userId, 'Must rollback')).rejects.toThrow(
        'test-outbox-abort',
      );
      expect(await prisma.notification.count({ where: { userId } })).toBe(
        notificationsBefore,
      );
      expect(
        await prisma.systemTask.count({
          where: { actorId: userId, kind: 'NOTIFICATION_EMAIL' },
        }),
      ).toBe(tasksBefore);
    } finally {
      if (previousKey === undefined) delete process.env.PANEL_SECURITY_KEY;
      else process.env.PANEL_SECURITY_KEY = previousKey;
    }
  });
});
