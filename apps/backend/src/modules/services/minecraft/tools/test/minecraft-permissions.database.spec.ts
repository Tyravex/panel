import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

describe('Minecraft permission migration on isolated PostgreSQL', () => {
  it('is repeatable, preserves existing permissions and grants only Owner', async () => {
    const db = new Client({ connectionString: requireIntegrationDatabase() });
    await db.connect();
    try {
      const schema = 'mc_test_' + randomUUID().replaceAll('-', '');
      await db.query('BEGIN');
      await db.query(`CREATE SCHEMA "${schema}"`);
      await db.query(`SET LOCAL search_path TO "${schema}"`);
      await db.query(
        'CREATE TABLE "Permission" ("id" TEXT PRIMARY KEY,"name" TEXT UNIQUE); CREATE TABLE "Role" ("id" TEXT PRIMARY KEY,"name" TEXT UNIQUE); CREATE TABLE "_PermissionToRole" ("A" TEXT REFERENCES "Permission"("id"),"B" TEXT REFERENCES "Role"("id"),UNIQUE("A","B")); INSERT INTO "Role" VALUES (\'owner\',\'Owner\'),(\'admin\',\'Administrator\'); INSERT INTO "Permission" VALUES (\'existing\',\'custom:read\'); INSERT INTO "_PermissionToRole" VALUES (\'existing\',\'admin\')',
      );
      const migration = readFileSync(
        resolve(
          process.cwd(),
          'prisma/migrations/20261128040000_minecraft_tools_permissions/migration.sql',
        ),
        'utf8',
      );
      await db.query(migration);
      await db.query(migration);
      const result = await db.query(
        'SELECT r."name",COUNT(*)::int AS count FROM "_PermissionToRole" p JOIN "Role" r ON r."id"=p."B" GROUP BY r."name" ORDER BY r."name"',
      );
      expect(result.rows).toEqual([
        { name: 'Administrator', count: 1 },
        { name: 'Owner', count: 3 },
      ]);
      expect(
        (
          await db.query<{ count: number }>(
            'SELECT COUNT(*)::int AS count FROM "Permission"',
          )
        ).rows[0].count,
      ).toBe(4);
    } finally {
      await db.query('ROLLBACK');
      await db.end();
    }
  });
});
