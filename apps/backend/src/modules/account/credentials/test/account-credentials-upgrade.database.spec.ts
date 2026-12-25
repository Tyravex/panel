import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
import {
  createMigrationDatabase,
  migrationSql,
  serviceCutoverMigration,
} from '@/test/database/migration-database';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

const baseline = '20261213030000_panel_update_installer';
const upgrade = '20261215010000_account_credentials';

describe('account credentials upgrade from the RC.5 database', () => {
  let fixture: Awaited<ReturnType<typeof createMigrationDatabase>>;
  let db: PrismaClient;
  let owner: number, member: number, serviceId: string;
  let before: unknown[], after: unknown[];

  beforeAll(async () => {
    fixture = await createMigrationDatabase();
    const folders = (await readdir(resolve('prisma/migrations')))
      .filter(
        (name) =>
          /^\d{14}_/.test(name) &&
          name >= serviceCutoverMigration &&
          name <= baseline,
      )
      .sort();
    expect(folders.at(-1)).toBe(baseline);
    for (const folder of folders)
      await fixture.client.query(await migrationSql(folder));
    const name = (
      await fixture.client.query<{ name: string }>(
        'SELECT current_database() AS name',
      )
    ).rows[0].name;
    if (!/^tyravex_migration_[a-f0-9]{32}$/.test(name))
      throw new Error('Owned upgrade fixture required');
    const url = new URL(requireIntegrationDatabase());
    url.pathname = `/${name}`;
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }),
    });
    const marker = randomUUID();
    owner = (
      await db.user.create({
        data: {
          username: `upgrade_owner_${marker}`,
          email: `owner_${marker}@example.invalid`,
          password: 'upgrade-test-hash-only',
        },
      })
    ).id;
    member = (
      await db.user.create({
        data: {
          username: `upgrade_member_${marker}`,
          email: `member_${marker}@example.invalid`,
          password: 'upgrade-test-hash-only',
        },
      })
    ).id;
    const category = await db.serviceCategory.create({
      data: { key: marker, name: 'Upgrade fixture' },
    });
    const node = await db.node.create({
      data: { name: 'Upgrade fixture', tokenHash: marker },
    });
    const service = await db.service.create({
      data: {
        name: 'Existing installed service',
        userId: owner,
        categoryId: category.id,
        nodeId: node.id,
        installStatus: 'INSTALLED',
        memoryMb: 512,
        diskMb: 1024,
      },
    });
    serviceId = service.id;
    await db.serviceMember.create({
      data: { serviceId, userId: member, permissions: ['service:view'] },
    });
    await db.session.create({
      data: { userId: owner, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const snapshot = () =>
      Promise.all([
        db.user.findMany({ orderBy: { id: 'asc' } }),
        db.service.findMany({ orderBy: { id: 'asc' } }),
        db.serviceMember.findMany({ orderBy: { id: 'asc' } }),
        db.session.findMany({ orderBy: { id: 'asc' } }),
        db.node.findMany({ orderBy: { id: 'asc' } }),
      ]);
    before = await snapshot();
    await fixture.client.query(await migrationSql(upgrade));
    after = await snapshot();
  }, 60_000);

  afterAll(async () => {
    await db?.$disconnect();
    await fixture?.close();
  });

  it('preserves existing users, installed services, grants, sessions and node assignments', async () => {
    expect(after).toEqual(before);
    const tables = await fixture.client.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname='public' AND tablename IN ('AccountApiKey','AccountSshKey','AccountEmailChange') ORDER BY 1`,
    );
    expect(tables.rows.map((row) => row.name)).toEqual([
      'AccountApiKey',
      'AccountEmailChange',
      'AccountSshKey',
    ]);
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } }))
        .installStatus,
    ).toBe('INSTALLED');
  });

  it('creates new credentials without changing existing grants and cascades only the deleted account', async () => {
    for (const userId of [owner, member]) {
      await fixture.client.query(
        `INSERT INTO "AccountApiKey" ("id","userId","label","prefix","secretHash","scopes","serviceIds","expiresAt") VALUES ($1,$2,'upgrade test','test_upgrade',$3,ARRAY['services:read'],$4,now()+INTERVAL '1 day')`,
        [randomUUID(), userId, randomBytes(32).toString('hex'), [serviceId]],
      );
      await fixture.client.query(
        `INSERT INTO "AccountSshKey" ("id","userId","label","publicKey","fingerprint") VALUES ($1,$2,'upgrade test','ssh-ed25519 upgrade-fixture-only',$3)`,
        [randomUUID(), userId, `upgrade-${userId}`],
      );
      await fixture.client.query(
        `INSERT INTO "AccountEmailChange" ("id","userId","oldEmail","newEmail","securityFingerprint","tokenHash","expiresAt") VALUES ($1,$2,$3,$4,$5,$6,now()+INTERVAL '1 hour')`,
        [
          randomUUID(),
          userId,
          `old_${userId}@example.invalid`,
          `new_${userId}@example.invalid`,
          randomBytes(32).toString('hex'),
          randomBytes(32).toString('hex'),
        ],
      );
    }
    expect(
      (
        await db.serviceMember.findUniqueOrThrow({
          where: { serviceId_userId: { serviceId, userId: member } },
        })
      ).permissions,
    ).toEqual(['service:view']);
    await db.user.delete({ where: { id: member } });
    for (const table of [
      'AccountApiKey',
      'AccountSshKey',
      'AccountEmailChange',
    ] as const) {
      // The table names are fixed test constants, never external input.
      const rows = await fixture.client.query<{ userId: number }>(
        `SELECT "userId" FROM "${table}"`,
      );
      expect(rows.rows).toEqual([{ userId: owner }]);
    }
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).userId,
    ).toBe(owner);
    expect(await db.session.count({ where: { userId: owner } })).toBe(1);
  });
});
