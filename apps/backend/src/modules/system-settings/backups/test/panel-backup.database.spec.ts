import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, open, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { PanelBackupStore } from '../panel-backup.store';
import { restorePanelBackup } from '../panel-backup.restore';
import { Pool } from 'pg';

const databaseUrl = requireIntegrationDatabase();
describe('Encrypted panel backup with real PostgreSQL dump', () => {
  let directory: string, store: PanelBackupStore;
  const id = randomUUID();
  const fixtureName = 'restore_fixture_' + randomUUID();
  let fixtureId: number;
  const old = {
    database: process.env.DATABASE_URL,
    key: process.env.PANEL_BACKUP_KEY,
    directory: process.env.PANEL_BACKUP_DIRECTORY,
  };
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'tyravex-panel-backup-test-'));
    process.env.DATABASE_URL = databaseUrl;
    process.env.PANEL_BACKUP_KEY = randomBytes(32).toString('base64');
    process.env.PANEL_BACKUP_DIRECTORY = directory;
    store = new PanelBackupStore();
    const source = new Pool({ connectionString: databaseUrl, max: 1 });
    try {
      fixtureId = (
        await source.query<{ id: number }>(
          'INSERT INTO "User" (username,email,password,"updatedAt") VALUES ($1,$2,$3,CURRENT_TIMESTAMP) RETURNING id',
          [fixtureName, fixtureName + '@test.invalid', 'test-fixture-no-login'],
        )
      ).rows[0].id;
      await source.query(
        'INSERT INTO "Session" (id,"userId","expiresAt","updatedAt") VALUES ($1,$2,CURRENT_TIMESTAMP+interval \'1 hour\',CURRENT_TIMESTAMP)',
        [id, fixtureId],
      );
    } finally {
      await source.end();
    }
  });
  afterAll(async () => {
    const source = new Pool({ connectionString: databaseUrl, max: 1 });
    try {
      if (fixtureId)
        await source.query('DELETE FROM "User" WHERE id=$1 AND username=$2', [
          fixtureId,
          fixtureName,
        ]);
    } finally {
      await source.end();
    }
    for (const [key, value] of Object.entries({
      DATABASE_URL: old.database,
      PANEL_BACKUP_KEY: old.key,
      PANEL_BACKUP_DIRECTORY: old.directory,
    }))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    if (
      !resolve(directory).startsWith(
        join(resolve(tmpdir()), 'tyravex-panel-backup-test-'),
      )
    )
      throw new Error('Unexpected owned test directory');
    await rm(directory, { recursive: true, force: true });
  });
  it('creates an encrypted artifact from the disposable database and authenticates its contents', async () => {
    expect((await store.readiness()).ready).toBe(true);
    const artifact = await store.create(id, false);
    expect(artifact.bytes).toBeGreaterThan(100);
    expect(await store.verify(id, artifact.sha256)).toMatchObject({
      verified: true,
    });
    const bytes = await readFile(join(directory, `${id}.tvxbackup`));
    expect(bytes.subarray(0, 10).toString()).toBe('TYRAVEXBK1');
    expect(bytes.includes(Buffer.from('CREATE TABLE'))).toBe(false);
    const name = 'tyravex_restore_test_' + randomUUID().replaceAll('-', '');
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    let created = false;
    try {
      if (!/^tyravex_restore_test_[a-f0-9]{32}$/.test(name))
        throw new Error('Invalid owned restore database');
      await pool.query(`CREATE DATABASE "${name}"`);
      created = true;
      const target = new URL(databaseUrl);
      target.pathname = '/' + name;
      const restored = await restorePanelBackup({
        file: join(directory, `${id}.tvxbackup`),
        sha256: artifact.sha256,
        databaseUrl: target.href,
        confirmDatabase: name,
      });
      expect(restored).toMatchObject({ restored: true, sessionsRevoked: true });
      const restoredPool = new Pool({ connectionString: target.href, max: 1 });
      try {
        expect(
          (
            await restoredPool.query<{ count: number }>(
              'SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL',
            )
          ).rows[0].count,
        ).toBeGreaterThanOrEqual(53);
        expect(
          (
            await restoredPool.query<{ count: number }>(
              'SELECT count(*)::int AS count FROM "Session" WHERE "revokedAt" IS NULL',
            )
          ).rows[0].count,
        ).toBe(0);
        const restoredSession = await restoredPool.query<{
          revokedAt: Date | null;
        }>('SELECT "revokedAt" FROM "Session" WHERE id=$1', [id]);
        expect(restoredSession.rows).toHaveLength(1);
        expect(restoredSession.rows[0].revokedAt).not.toBeNull();
      } finally {
        await restoredPool.end();
      }
      await expect(
        restorePanelBackup({
          file: join(directory, `${id}.tvxbackup`),
          sha256: artifact.sha256,
          databaseUrl: target.href,
          confirmDatabase: name,
        }),
      ).rejects.toThrow('RESTORE_REQUIRES_EMPTY_DATABASE');
    } finally {
      if (created) await pool.query(`DROP DATABASE "${name}"`);
      await pool.end();
    }
    const handle = await open(join(directory, `${id}.tvxbackup`), 'r+');
    try {
      await handle.write(
        Buffer.from([bytes[bytes.length - 1] ^ 255]),
        0,
        1,
        bytes.length - 1,
      );
    } finally {
      await handle.close();
    }
    await expect(store.verify(id, artifact.sha256)).rejects.toThrow(
      'BACKUP_CHECKSUM_FAILED',
    );
    const forgedDigest = createHash('sha256')
      .update(await readFile(join(directory, `${id}.tvxbackup`)))
      .digest('hex');
    await expect(store.verify(id, forgedDigest)).rejects.toThrow();
    await expect(store.stream('../outside')).rejects.toThrow(
      'INVALID_BACKUP_ID',
    );
  }, 60000);
  it('enforces the storage quota while streaming and cleans only the failed temporary archive', async () => {
    const used = await store.usage(),
      next = randomUUID();
    await expect(
      store.create(next, false, undefined, (used + 64) / 1048576),
    ).rejects.toThrow('BACKUP_STORAGE_LIMIT');
    expect(await store.usage()).toBe(used);
    const names = await readdir(directory);
    expect(names).toContain(id + '.tvxbackup');
    expect(names).not.toContain(next + '.tmp');
    expect(names).not.toContain(next + '.tvxbackup');
  }, 30000);
});
