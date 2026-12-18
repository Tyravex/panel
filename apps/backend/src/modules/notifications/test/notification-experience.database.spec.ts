import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationPreferencesService } from '../notification-preferences.service';

const databaseUrl = requireIntegrationDatabase();
describe('Notification experience preferences on isolated PostgreSQL', () => {
  const schema = 'notice_experience_' + randomUUID().replaceAll('-', '');
  const client = new Client({ connectionString: databaseUrl });
  let prisma: PrismaService;
  let userId: number;
  beforeAll(async () => {
    await client.connect();
    prisma = new PrismaService();
    await prisma.$connect();
    const id = randomUUID();
    userId = (
      await prisma.user.create({
        data: {
          username: 'notice_exp_' + id,
          email: id + '@example.invalid',
          password: 'isolated-test-only',
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await prisma?.$disconnect();
    if (!/^notice_experience_[a-f0-9]{32}$/.test(schema))
      throw new Error('Unsafe test schema cleanup');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
  });
  it('extends the previous preference contract without rewriting legacy settings', async () => {
    await client.query(
      `CREATE SCHEMA "${schema}"; CREATE TABLE "${schema}"."NotificationPreference" (id TEXT PRIMARY KEY,value JSONB NOT NULL,CONSTRAINT "NotificationPreference_value_check" CHECK (jsonb_typeof(value)='object' AND value-ARRAY['showSuccess','categories','channels']='{}'::jsonb))`,
    );
    const original = {
      showSuccess: false,
      channels: { discord: true, toast: false },
    };
    await client.query(
      `INSERT INTO "${schema}"."NotificationPreference" VALUES('old',$1)`,
      [original],
    );
    const migration = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261218050000_notification_experience/migration.sql',
      ),
      'utf8',
    ).replaceAll(
      '"NotificationPreference"',
      `"${schema}"."NotificationPreference"`,
    );
    await client.query(migration);
    const row = (
      await client.query<{ value: unknown }>(
        `SELECT value FROM "${schema}"."NotificationPreference" WHERE id='old'`,
      )
    ).rows[0];
    expect(row.value).toEqual(original);
    for (const value of [
      { sound: { volume: 101 } },
      { sound: { tone: 'external-url' } },
      { hideContent: 'yes' },
      { quietHours: { days: [] } },
      { quietHours: { days: ['1'] } },
      { quietHours: { start: '24:00' } },
      { severities: { fatal: true } },
    ]) {
      await expect(
        client.query(
          `INSERT INTO "${schema}"."NotificationPreference" VALUES($1,$2)`,
          [randomUUID(), value],
        ),
      ).rejects.toThrow();
    }
  });
  it('persists new settings, merges partial changes and rejects stale versions', async () => {
    const service = new NotificationPreferencesService(prisma);
    const first = await service.save(userId, {
      expectedVersion: 0,
      sound: { tone: 'chime', volume: 75 },
      quietHours: {
        enabled: true,
        start: '22:00',
        end: '07:00',
        days: [5],
        timeZone: 'Europe/Warsaw',
      },
      hideContent: true,
      severities: { info: false },
    });
    expect(first).toMatchObject({
      version: 1,
      hideContent: true,
      sound: { tone: 'chime', volume: 75 },
      severities: { info: false, error: true },
    });
    await service.save(userId, {
      expectedVersion: 1,
      sound: { volume: 15 },
      quietHours: { end: '08:00' },
    });
    await expect(
      service.save(userId, { expectedVersion: 1, hideContent: false }),
    ).rejects.toThrow('NOTIFICATION_PREFERENCES_CHANGED');
    expect(await service.get(userId)).toMatchObject({
      version: 2,
      hideContent: true,
      sound: { tone: 'chime', volume: 15 },
      quietHours: {
        start: '22:00',
        end: '08:00',
        days: [5],
        timeZone: 'Europe/Warsaw',
      },
    });
  });
  it('keeps administrative preferences independent and rejects self-service access without administrative rights', async () => {
    const service = new NotificationPreferencesService(prisma);
    const before = await service.get(userId);
    expect(() =>
      service.administrative(userId, [], { channels: { sound: true } }),
    ).toThrow('NOTIFICATION_AUDIENCE_FORBIDDEN');
    const saved = await service.administrative(userId, ['node:read'], {
      expectedVersion: 0,
      channels: { sound: true },
      sound: { volume: 25 },
    });
    expect(saved.channels.sound).toBe(true);
    expect(saved.version).toBe(1);
    expect(await service.get(userId)).toEqual(before);
    await expect(
      service.administrative(userId, ['node:read'], {
        expectedVersion: 0,
        channels: { sound: false },
      }),
    ).rejects.toThrow('NOTIFICATION_PREFERENCES_CHANGED');
    const rows = await prisma.notificationPreference.findMany({
      where: { userId },
    });
    expect(
      rows.some(
        (row) => row.scopeKey === 'administrative' && row.serviceId === null,
      ),
    ).toBe(true);
  });
  it('extends category/privacy JSON constraints without changing existing choices and rejects unknown nested options', async () => {
    const before = (
      await client.query(
        `SELECT value FROM "${schema}"."NotificationPreference" ORDER BY id`,
      )
    ).rows;
    const migration = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261218110000_notification_category_preferences/migration.sql',
      ),
      'utf8',
    )
      .replaceAll(
        '"NotificationPreference"',
        `"${schema}"."NotificationPreference"`,
      )
      .replaceAll(
        'tyravex_notification_category_overrides_valid',
        `"${schema}".tyravex_notification_category_overrides_valid`,
      );
    await client.query(migration);
    expect(
      (
        await client.query(
          `SELECT value FROM "${schema}"."NotificationPreference" ORDER BY id`,
        )
      ).rows,
    ).toEqual(before);
    const service = new NotificationPreferencesService(prisma),
      current = await service.get(userId);
    const saved = await service.save(userId, {
      expectedVersion: current.version,
      hideServiceName: true,
      hideTechnicalDetails: true,
      categoryOverrides: {
        SECURITY: { channels: { toast: false }, severities: { info: false } },
      },
    });
    expect(saved).toMatchObject({
      hideContent: true,
      hideServiceName: true,
      hideTechnicalDetails: true,
      categoryOverrides: {
        SECURITY: { channels: { toast: false }, severities: { info: false } },
      },
    });
    for (const value of [
      { categoryOverrides: { NOT_A_CATEGORY: {} } },
      { categoryOverrides: { SECURITY: { execute: 'sql' } } },
      { categoryOverrides: { SECURITY: { channels: { email: 'yes' } } } },
    ]) {
      await expect(
        prisma.notificationPreference.updateMany({
          where: { userId, scopeKey: 'account' },
          data: { value },
        }),
      ).rejects.toThrow();
    }
    expect((await service.get(userId)).version).toBe(saved.version);
  });
});
