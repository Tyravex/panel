import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationsService } from '../notifications.service';
import { NotificationSummaryService } from '../summary/notification-summary.service';
import { NotificationDeliveryRepository } from '../delivery/notification-delivery.repository';
import { recordAlertObservation } from '@/modules/system-settings/alerts/system-alert-incidents';

const databaseUrl = requireIntegrationDatabase();
describe('Incident reminders and additive history preservation', () => {
  const suffix = randomUUID();
  const sourceKey = `nodeOffline:reminder-${suffix}`;
  const config = { ...DEFAULT_CONFIGURATION.alerts, enabled: true };
  const observation = {
    event: 'nodeOffline' as const,
    resourceId: `reminder-${suffix}`,
    resourceName: 'Isolated node',
    unhealthy: true,
  };
  const start = new Date();
  const client = new Client({ connectionString: databaseUrl });
  const schema = 'reminder_upgrade_' + suffix.replaceAll('-', '');
  let prisma: PrismaService;
  let userId: number;
  let service: NotificationsService;
  const incidentIds: string[] = [];
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    await client.connect();
    userId = (
      await prisma.user.create({
        data: {
          username: `reminder-${suffix}`,
          email: `${suffix}@example.invalid`,
          password: 'isolated-only',
        },
      })
    ).id;
    service = new NotificationsService(prisma);
  });
  afterAll(async () => {
    try {
      await client.query('SET search_path TO public');
      if (!/^reminder_upgrade_[a-f0-9]{32}$/.test(schema))
        throw new Error('Unsafe test cleanup');
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      if (userId) {
        await prisma.notification.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } });
      }
      await prisma.systemTask.deleteMany({
        where: {
          OR: incidentIds.map((id) => ({
            dedupeKey: { startsWith: `system-incident:${id}:` },
          })),
        },
      });
      await prisma.systemAlertIncident.deleteMany({
        where: { id: { in: incidentIds } },
      });
    } finally {
      await client.end();
      await prisma?.$disconnect();
    }
  });
  const options = (id: string, revision: number) => ({
    audience: 'ADMIN' as const,
    category: 'INFRASTRUCTURE' as const,
    severity: 'error' as const,
    eventKey: observation.event,
    resourceType: 'NODE',
    resourceId: observation.resourceId,
    incidentId: id,
    sourceRevision: revision,
    dedupeKey: `system:${id}:active`,
    dedupeBehavior: 'incident' as const,
  });
  it('coalesces unread reminders and creates one fresh error after reading, while keeping retries idempotent', async () => {
    await recordAlertObservation(prisma, observation, config, start);
    const incident = await prisma.systemAlertIncident.findUniqueOrThrow({
      where: { sourceKey },
    });
    incidentIds.push(incident.id);
    const received = await Promise.all(
      Array.from({ length: 6 }, () =>
        service.create(userId, 'Node is offline', options(incident.id, 1)),
      ),
    );
    expect(new Set(received.map((row) => row.id)).size).toBe(1);
    const id = received[0].id;
    await prisma.notification.update({ where: { id }, data: { read: true } });
    const readReceipt = await prisma.notification.findUniqueOrThrow({
      where: { id },
    });
    expect(
      (await service.create(userId, 'Retried task', options(incident.id, 1)))
        .id,
    ).toBe(id);
    expect(await prisma.notification.count({ where: { userId } })).toBe(1);
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(start.getTime() + 60 * 60_000),
    );
    const reminders = await Promise.all(
      Array.from({ length: 4 }, () =>
        service.create(userId, 'Node remains offline', options(incident.id, 2)),
      ),
    );
    const reminderId = reminders[0].id;
    expect(reminderId).not.toBe(id);
    expect(reminders.every((row) => row.id === reminderId && !row.read)).toBe(
      true,
    );
    expect(
      await prisma.notification.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({
      read: true,
      content: readReceipt.content,
      createdAt: readReceipt.createdAt,
      supersededById: reminderId,
    });
    expect(
      await prisma.notification.findUniqueOrThrow({
        where: { id: reminderId },
      }),
    ).toMatchObject({
      read: false,
      occurrences: 1,
      reminderCount: 0,
      deliveryRevision: 1,
      sourceRevision: 2,
      relatedNotificationId: id,
    });
    expect(
      (await new NotificationSummaryService(prisma).get(userId, ['node:read']))
        .administrative?.importantUnread,
    ).toBe(1);
    // Dedupe spans days, not the generic 24-hour occurrence window.
    await prisma.notification.update({
      where: { id: reminderId },
      data: { lastOccurredAt: new Date(start.getTime() - 3 * 86400000) },
    });
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(start.getTime() + 2 * 60 * 60_000),
    );
    expect(
      (await service.create(userId, 'Still offline', options(incident.id, 3)))
        .id,
    ).toBe(reminderId);
    expect(await prisma.notification.count({ where: { userId } })).toBe(2);
    expect(
      await prisma.notification.findUniqueOrThrow({
        where: { id: reminderId },
      }),
    ).toMatchObject({
      read: false,
      reminderCount: 1,
      deliveryRevision: 2,
      sourceRevision: 3,
    });
  });
  it('rejects a stale reminder after recovery and opens a separate episode on the next outage', async () => {
    const original = incidentIds[0];
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      config,
      new Date(start.getTime() + 3 * 60 * 60_000),
    );
    await expect(
      service.create(userId, 'Stale outage', options(original, 3)),
    ).rejects.toThrow('NOTIFICATION_INCIDENT_SUPERSEDED');
    const old = await prisma.notification.findFirstOrThrow({
      where: { userId, incidentId: original },
    });
    expect(old.read).toBe(true);
    expect(old.resolvedAt).not.toBeNull();
    await recordAlertObservation(
      prisma,
      observation,
      config,
      new Date(start.getTime() + 4 * 60 * 60_000),
    );
    const next = await prisma.systemAlertIncident.findUniqueOrThrow({
      where: { sourceKey },
    });
    incidentIds.push(next.id);
    expect(next.id).not.toBe(original);
    expect(next.revision).toBe(1);
    const fresh = await service.create(
      userId,
      'New outage',
      options(next.id, 1),
    );
    expect(fresh.id).not.toBe(old.id);
    expect(fresh.read).toBe(false);
    // Recovery does not silently mark the preceding unread reminder as read.
    expect(
      (await new NotificationSummaryService(prisma).get(userId, ['node:read']))
        .administrative?.importantUnread,
    ).toBe(2);
  });
  async function episode(severity: 'error' | 'critical' | 'warning' | 'info') {
    const isolated = {
      ...observation,
      resourceId: `read-policy-${randomUUID()}`,
    };
    await recordAlertObservation(prisma, isolated, config, start);
    const incident = await prisma.systemAlertIncident.findUniqueOrThrow({
      where: { sourceKey: `nodeOffline:${isolated.resourceId}` },
    });
    incidentIds.push(incident.id);
    const input = (revision: number) => ({
      ...options(incident.id, revision),
      resourceId: isolated.resourceId,
      severity,
    });
    const first = await service.create(userId, 'First observation', input(1));
    const advance = (revision: number) =>
      recordAlertObservation(
        prisma,
        isolated,
        config,
        new Date(start.getTime() + (revision - 1) * 3600000),
      );
    return { incident, input, first, advance };
  }
  it.each(['error', 'critical'] as const)(
    'renews a read %s once per reminder and retains the complete read history',
    async (severity) => {
      const entry = await episode(severity);
      const delivery = await new NotificationDeliveryRepository(prisma).enqueue(
        prisma,
        { id: entry.first.id, deliveryRevision: 1 },
      );
      if (severity === 'critical')
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: { status: 'ACCEPTED' },
        });
      await prisma.notification.update({
        where: { id: entry.first.id },
        data: { read: true },
      });
      await entry.advance(2);
      const renewed = await Promise.all(
        Array.from({ length: 5 }, () =>
          service.create(userId, 'Later observation', entry.input(2)),
        ),
      );
      expect(new Set(renewed.map((row) => row.id)).size).toBe(1);
      expect(renewed[0]).toMatchObject({
        read: false,
        severity,
        sourceRevision: 2,
        relatedNotificationId: entry.first.id,
      });
      expect(renewed[0].id).not.toBe(entry.first.id);
      expect(
        await prisma.notificationDelivery.findUniqueOrThrow({
          where: { id: delivery.id },
        }),
      ).toMatchObject({
        status: severity === 'critical' ? 'ACCEPTED' : 'CANCELLED',
      });
      await prisma.notification.update({
        where: { id: renewed[0].id },
        data: { read: true },
      });
      const replay = await service.create(
        userId,
        'Duplicate task after reading',
        entry.input(2),
      );
      expect(replay.id).toBe(renewed[0].id);
      expect(replay.read).toBe(true);
      await entry.advance(3);
      const third = await service.create(
        userId,
        'Next reminder',
        entry.input(3),
      );
      expect(third.id).not.toBe(renewed[0].id);
      expect(third.read).toBe(false);
      const history = await prisma.notification.findMany({
        where: { userId, incidentId: entry.incident.id },
        orderBy: { id: 'asc' },
      });
      expect(history.map((row) => row.read)).toEqual([true, true, false]);
      expect(history.map((row) => row.supersededById)).toEqual([
        renewed[0].id,
        third.id,
        null,
      ]);
      expect(
        history.filter((row) => !row.read && !row.supersededById),
      ).toHaveLength(1);
    },
  );
  it.each(['warning', 'info'] as const)(
    'preserves the existing read-reminder behavior for %s',
    async (severity) => {
      const entry = await episode(severity);
      await prisma.notification.update({
        where: { id: entry.first.id },
        data: { read: true },
      });
      await entry.advance(2);
      const reminder = await service.create(userId, 'Reminder', entry.input(2));
      expect(reminder.id).toBe(entry.first.id);
      expect(reminder.read).toBe(true);
      expect(
        await prisma.notification.count({
          where: { incidentId: entry.incident.id, userId },
        }),
      ).toBe(1);
    },
  );
  it('rolls back renewal and preserves the old read receipt when its delivery outbox fails', async () => {
    const entry = await episode('critical');
    await prisma.notification.update({
      where: { id: entry.first.id },
      data: { read: true },
    });
    await entry.advance(2);
    const failing = new NotificationsService(prisma, undefined, {
      enqueue: () => Promise.reject(new Error('TEST_OUTBOX_FAILED')),
    });
    await expect(
      failing.create(userId, 'Failed new reminder', entry.input(2)),
    ).rejects.toThrow('TEST_OUTBOX_FAILED');
    expect(
      await prisma.notification.count({
        where: { incidentId: entry.incident.id, userId },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.findUniqueOrThrow({
        where: { id: entry.first.id },
      }),
    ).toMatchObject({ read: true, supersededById: null, sourceRevision: 1 });
    const delivered = await service.create(
      userId,
      'Retry after rollback',
      entry.input(2),
    );
    expect(delivered.id).not.toBe(entry.first.id);
    expect(delivered.read).toBe(false);
  });
  it('rechecks a read receipt committed while a reminder waits for the row lock', async () => {
    const entry = await episode('error');
    await entry.advance(2);
    let unlock!: () => void;
    const held = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    let ready!: () => void;
    const started = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const reading = prisma.$transaction(async (tx) => {
      await tx.notification.update({
        where: { id: entry.first.id },
        data: { read: true },
      });
      ready();
      await held;
    });
    try {
      await started;
      const pending = service.create(
        userId,
        'Concurrent reminder',
        entry.input(2),
      );
      await new Promise((resolve) => setTimeout(resolve, 25));
      unlock();
      await reading;
      const reminder = await pending;
      expect(reminder.id).not.toBe(entry.first.id);
      expect(reminder.read).toBe(false);
      expect(
        await prisma.notification.findUniqueOrThrow({
          where: { id: entry.first.id },
        }),
      ).toMatchObject({ read: true, supersededById: reminder.id });
    } finally {
      unlock();
      await reading;
    }
  });
  it('preserves every historical message/read marker while consolidating only the active inbox', async () => {
    await client.query(`CREATE SCHEMA "${schema}"; SET search_path TO "${schema}";
      CREATE TABLE "SystemAlertIncident"("id" TEXT PRIMARY KEY,"event" TEXT,"resourceId" TEXT,"openedAt" TIMESTAMP,"active" BOOLEAN);
      CREATE TABLE "Notification"("id" INTEGER PRIMARY KEY,"userId" INTEGER,"content" TEXT,"read" BOOLEAN,"createdAt" TIMESTAMP,"audience" TEXT,"severity" TEXT,"resolvedAt" TIMESTAMP,"lastOccurredAt" TIMESTAMP,"dedupeKey" TEXT);
      INSERT INTO "SystemAlertIncident" VALUES('episode','nodeOffline','node','2026-12-01',TRUE);`);
    for (const [id, read, revision] of [
      [1, true, 1],
      [2, false, 2],
      [3, true, 3],
    ] as const) {
      await client.query(
        "INSERT INTO \"Notification\" VALUES($1,7,$2,$3,'2026-12-02','ADMIN','error',NULL,'2026-12-02',$4)",
        [
          id,
          'tyravex:system:v1:' +
            JSON.stringify({
              incidentId: 'episode',
              event: 'nodeOffline',
              resourceId: 'node',
              revision,
            }),
          read,
          `system:episode:${revision}`,
        ],
      );
    }
    await client.query(
      "INSERT INTO \"Notification\" VALUES(4,7,'tyravex:system:v1:{broken',TRUE,'2026-12-02','ADMIN','error',NULL,'2026-12-02',NULL)",
    );
    const before = (
      await client.query(
        'SELECT "id","content","read","createdAt" FROM "Notification" ORDER BY "id"',
      )
    ).rows;
    await client.query(
      readFileSync(
        resolve(
          process.cwd(),
          'prisma/migrations/20261218070000_notification_reminder_identity/migration.sql',
        ),
        'utf8',
      ),
    );
    expect(
      (
        await client.query(
          'SELECT "id","content","read","createdAt" FROM "Notification" ORDER BY "id"',
        )
      ).rows,
    ).toEqual(before);
    const rows = (
      await client.query(
        'SELECT "id","supersededById","incidentId","reminderCount","sourceRevision" FROM "Notification" ORDER BY "id"',
      )
    ).rows;
    expect(rows).toEqual([
      {
        id: 1,
        supersededById: 2,
        incidentId: 'episode',
        reminderCount: 0,
        sourceRevision: 1,
      },
      {
        id: 2,
        supersededById: null,
        incidentId: 'episode',
        reminderCount: 2,
        sourceRevision: 3,
      },
      {
        id: 3,
        supersededById: 2,
        incidentId: 'episode',
        reminderCount: 0,
        sourceRevision: 3,
      },
      {
        id: 4,
        supersededById: null,
        incidentId: null,
        reminderCount: 0,
        sourceRevision: null,
      },
    ]);
    await client.query('SET search_path TO public');
  });
});
