import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { Client } from 'pg';
import { requireIntegrationDatabase } from '../test-database.guard';

const migrations = resolve(process.cwd(), 'prisma/migrations');
export const serviceCutoverMigration = '20261122010000_service_members_cutover';

export async function migrationSql(name: string): Promise<string> {
  if (!/^[0-9]{14}_[a-z0-9_]+$/.test(name))
    throw new Error('Invalid test migration name.');
  return readFile(join(migrations, name, 'migration.sql'), 'utf8');
}

/** Each upgrade fixture owns a separate database inside the disposable PostgreSQL instance. */
export async function createMigrationDatabase() {
  const url = requireIntegrationDatabase();
  if (process.env.TYRAVEX_TEST_DATABASE_ACTIVE !== '1')
    throw new Error('The isolated database runner is required.');
  const name = `tyravex_migration_${randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: url });
  const target = new URL(url);
  target.pathname = `/${name}`;
  const client = new Client({ connectionString: target.toString() });
  let created = false;
  const close = async () => {
    await client.end();
    try {
      if (created && /^tyravex_migration_[a-f0-9]{32}$/.test(name)) {
        await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
        created = false;
      }
    } finally {
      await admin.end();
    }
  };
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    await client.connect();
    const folders = (await readdir(migrations, { withFileTypes: true }))
      .filter(
        (item) => item.isDirectory() && item.name < serviceCutoverMigration,
      )
      .map((item) => item.name)
      .sort();
    for (const folder of folders)
      await client.query(await migrationSql(folder));
    return { client, close };
  } catch (error) {
    await close();
    throw error;
  }
}
