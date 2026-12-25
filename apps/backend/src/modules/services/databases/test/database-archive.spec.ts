import {
  mkdtemp,
  writeFile,
  readFile,
  appendFile,
  readdir,
  rm,
  utimes,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  DatabaseArchiveStore,
  databaseArchiveId,
} from '../backups/database-archive.store';
import {
  exactInput,
  integer,
  nextDatabaseBackup,
} from '../operations/database-workspace.contract';
import { publicCell, objectName } from '../browser/database-browser';

describe('Database archive and query boundaries', () => {
  let root: string;
  let store: DatabaseArchiveStore;
  const previous = {
    root: process.env.SERVICE_DATABASE_BACKUP_DIRECTORY,
    key: process.env.SERVICE_ENVIRONMENT_KEY,
  };
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'tyravex-db-archive-test-'));
    process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = root;
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    store = new DatabaseArchiveStore();
  });
  afterAll(async () => {
    if (previous.root === undefined)
      delete process.env.SERVICE_DATABASE_BACKUP_DIRECTORY;
    else process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = previous.root;
    if (previous.key === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = previous.key;
    await rm(root, { recursive: true, force: true });
  });
  it('round-trips an encrypted archive with its exact digest and length', async () => {
    const source = await store.temporary();
    const content = Buffer.from('database-only-test-record\n');
    await writeFile(source, content);
    const saved = await store.save('db-a', source);
    expect(
      (await readFile(join(root, `${saved.id}.dbbackup`))).includes(content),
    ).toBe(false);
    const opened = await store.verified('db-a', saved);
    expect(await readFile(opened)).toEqual(content);
    await store.removeTemporary(source);
    await store.removeTemporary(opened);
    await store.remove(saved.id);
  });
  it('rejects cross-database metadata substitution and corrupted archives without leaving plaintext', async () => {
    const source = await store.temporary();
    await writeFile(source, 'one-row');
    const saved = await store.save('db-a', source);
    await expect(store.verified('db-b', saved)).rejects.toThrow();
    await appendFile(join(root, `${saved.id}.dbbackup`), Buffer.from([1]));
    await expect(store.verified('db-a', saved)).rejects.toThrow(
      'DATABASE_ARCHIVE_INVALID',
    );
    await store.removeTemporary(source);
    await store.remove(saved.id);
    expect(await readdir(root)).toEqual([]);
  });
  it('rejects path traversal, unknown request fields and invalid pagination', () => {
    expect(() => databaseArchiveId('../secret')).toThrow();
    expect(() => objectName('table\u0000')).toThrow();
    expect(() =>
      exactInput({ userId: 'u', sql: 'DELETE' }, ['userId']),
    ).toThrow();
    expect(() => integer(-1, 0, 1000)).toThrow();
    expect(() => integer(1.5, 0, 1000)).toThrow();
  });
  it('cleans abandoned generated files while retaining registered archives and active temporary files', async () => {
    const orphan = '11111111-1111-1111-1111-111111111111';
    const retained = '22222222-2222-2222-2222-222222222222';
    const active = await store.temporary();
    const abandoned = join(root, '33333333-3333-3333-3333-333333333333.tmp');
    const files = [
      join(root, orphan + '.dbbackup'),
      join(root, retained + '.dbbackup'),
      active,
      abandoned,
    ];
    for (const file of files) {
      await writeFile(file, 'test');
      await utimes(file, new Date(0), new Date(0));
    }
    await store.discardOldUnreferenced((id) =>
      Promise.resolve(id === retained),
    );
    expect(await readdir(root)).toEqual(
      expect.arrayContaining([
        retained + '.dbbackup',
        active.split(/[\\/]/).at(-1),
      ]),
    );
    expect((await readdir(root)).includes(orphan + '.dbbackup')).toBe(false);
    expect(
      (await readdir(root)).includes(abandoned.split(/[\\/]/).at(-1)!),
    ).toBe(false);
    await store.removeTemporary(active);
    await store.remove(retained);
  });
  it('bounds documents and binary cells and computes the next UTC occurrence', () => {
    expect(publicCell(Buffer.from('secret'))).toBe('[binary]');
    expect(String(publicCell('a'.repeat(5000))).length).toBe(2048);
    expect(
      nextDatabaseBackup(2, 0, new Date('2026-12-21T02:00:00Z')).toISOString(),
    ).toBe('2026-12-22T02:00:00.000Z');
  });
});
