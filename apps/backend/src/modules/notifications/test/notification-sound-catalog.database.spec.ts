import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { NOTIFICATION_SOUND_TONES } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationPreferencesService } from '../notification-preferences.service';

const databaseUrl = requireIntegrationDatabase();
describe('Notification sound catalogue on isolated PostgreSQL', () => {
  const schema = 'sound_catalog_' + randomUUID().replaceAll('-', '');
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
          username: 'sound_' + id,
          email: id + '@example.invalid',
          password: 'isolated-test-only',
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await prisma?.$disconnect();
    if (!/^sound_catalog_[a-f0-9]{32}$/.test(schema))
      throw Error('Unsafe test cleanup');
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await client.end();
  });
  it('extends the old allowlist without rewriting existing choices in any scope', async () => {
    await client.query(
      `CREATE SCHEMA "${schema}"; CREATE TABLE "${schema}"."NotificationPreference" (id text PRIMARY KEY, "scopeKey" text NOT NULL, value jsonb NOT NULL, CONSTRAINT "NotificationPreference_value_check" CHECK (value->'sound'->>'tone' IN ('soft','chime','pulse')))`,
    );
    const scopes = ['account', 'administrative', 'service:test'];
    for (let i = 0; i < scopes.length; i++)
      await client.query(
        `INSERT INTO "${schema}"."NotificationPreference" VALUES($1,$2,$3)`,
        [
          String(i),
          scopes[i],
          {
            sound: { tone: ['soft', 'chime', 'pulse'][i], volume: 35 },
            hideContent: true,
          },
        ],
      );
    const before = (
      await client.query(
        `SELECT * FROM "${schema}"."NotificationPreference" ORDER BY id`,
      )
    ).rows;
    const migration = readFileSync(
      resolve(
        process.cwd(),
        'prisma/migrations/20261218140000_notification_sound_catalog/migration.sql',
      ),
      'utf8',
    )
      .replaceAll(
        '"NotificationPreference"',
        `"${schema}"."NotificationPreference"`,
      )
      .replaceAll(
        'tyravex_notification_sound_valid',
        `"${schema}".tyravex_notification_sound_valid`,
      );
    await client.query(migration);
    expect(
      (
        await client.query(
          `SELECT * FROM "${schema}"."NotificationPreference" ORDER BY id`,
        )
      ).rows,
    ).toEqual(before);
    for (const tone of NOTIFICATION_SOUND_TONES)
      await client.query(
        `INSERT INTO "${schema}"."NotificationPreference" VALUES($1,'account',$2)`,
        [randomUUID(), { sound: { tone, volume: 75 } }],
      );
    for (const sound of [
      { tone: 'unknown' },
      { tone: 'https://example.invalid/sound.mp3' },
      { tone: null },
      { volume: 101 },
      { volume: -1 },
      { volume: 1.5 },
      { volume: '35' },
      { url: 'x' },
    ])
      await expect(
        client.query(
          `INSERT INTO "${schema}"."NotificationPreference" VALUES($1,'account',$2)`,
          [randomUUID(), { sound }],
        ),
      ).rejects.toThrow();
    await expect(
      client.query(
        `INSERT INTO "${schema}"."NotificationPreference" VALUES($1,'account',$2)`,
        [
          randomUUID(),
          { categoryOverrides: { SECRET: { channels: { sound: true } } } },
        ],
      ),
    ).rejects.toThrow();
  });
  it('persists all tones independently for personal and administrative settings and preserves CAS', async () => {
    const service = new NotificationPreferencesService(prisma);
    let version = 0;
    for (const tone of NOTIFICATION_SOUND_TONES) {
      const saved = await service.save(userId, {
        expectedVersion: version,
        sound: { tone, volume: 40 },
      });
      version = saved.version;
      expect((await service.get(userId)).sound).toEqual({ tone, volume: 40 });
    }
    const personal = await service.get(userId);
    let administrativeVersion = 0;
    for (const tone of NOTIFICATION_SOUND_TONES) {
      const saved = await service.administrative(userId, ['node:read'], {
        expectedVersion: administrativeVersion,
        sound: { tone, volume: 20 },
      });
      administrativeVersion = saved.version;
      expect(saved.sound).toEqual({ tone, volume: 20 });
    }
    expect(await service.get(userId)).toEqual(personal);
    await expect(
      service.save(userId, {
        expectedVersion: version - 1,
        sound: { tone: 'ping' },
      }),
    ).rejects.toThrow('NOTIFICATION_PREFERENCES_CHANGED');
  });
});
