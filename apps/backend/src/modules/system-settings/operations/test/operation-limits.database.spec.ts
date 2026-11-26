import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { PanelBackupStore } from '../../backups/panel-backup.store';
import { applyBackupRetention } from '../../backups/backup-retention';
import { cleanOperationHistory } from '../operation-history';

const url = requireIntegrationDatabase();
describe('Independent backup and history limits on isolated PostgreSQL', () => {
  let db: PrismaService, directory: string, store: PanelBackupStore;
  const ids: string[] = [];
  const previous = {
    url: process.env.DATABASE_URL,
    directory: process.env.PANEL_BACKUP_DIRECTORY,
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    directory = await mkdtemp(join(tmpdir(), 'tyravex-retention-test-'));
    process.env.PANEL_BACKUP_DIRECTORY = directory;
    store = new PanelBackupStore();
    db = new PrismaService();
    await db.$connect();
  });
  afterAll(async () => {
    try {
      await db.systemTask.deleteMany({ where: { id: { in: ids } } });
      await db.$disconnect();
    } finally {
      await removeTestDirectory();
      for (const [key, value] of Object.entries({
        DATABASE_URL: previous.url,
        PANEL_BACKUP_DIRECTORY: previous.directory,
      }))
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
  });
  async function removeTestDirectory() {
    if (
      !resolve(directory).startsWith(
        join(resolve(tmpdir()), 'tyravex-retention-test-'),
      )
    )
      throw new Error('Unexpected test path');
    await rm(directory, { force: true, recursive: true });
  }
  async function archive(automatic: boolean, age: number) {
    const id = randomUUID();
    ids.push(id);
    await writeFile(join(directory, id + '.tvxbackup'), Buffer.alloc(50));
    return db.systemTask.create({
      data: {
        id,
        kind: 'PANEL_BACKUP',
        status: 'SUCCEEDED',
        payload: {},
        ...(automatic ? { dedupeKey: 'panel-backup:' + id } : {}),
        createdAt: new Date(Date.now() - age * 86400000),
        finishedAt: new Date(Date.now() - age * 86400000),
        result: { bytes: 50, sha256: 'a'.repeat(64) },
      },
    });
  }
  it('removes old archives only from the selected retention group', async () => {
    const manual = await Promise.all([
      archive(false, 1),
      archive(false, 2),
      archive(false, 3),
    ]);
    const automatic = await Promise.all([archive(true, 1), archive(true, 2)]);
    const config = {
      ...DEFAULT_CONFIGURATION.backups,
      manualRetentionCount: 2,
      retentionCount: 1,
    };
    await applyBackupRetention(db, store, config, 'automatic');
    await expect(
      access(join(directory, automatic[1].id + '.tvxbackup')),
    ).rejects.toThrow();
    for (const row of manual)
      await expect(
        access(join(directory, row.id + '.tvxbackup')),
      ).resolves.toBeUndefined();
    await applyBackupRetention(db, store, config, 'manual');
    await expect(
      access(join(directory, manual[2].id + '.tvxbackup')),
    ).rejects.toThrow();
    expect(await store.usage()).toBe(150);
    expect(
      (await db.systemTask.findUniqueOrThrow({ where: { id: manual[2].id } }))
        .result,
    ).toMatchObject({ deleted: true });
  });
  it('blocks full storage before spawning pg_dump and preserves all stored files', async () => {
    const before = await store.usage();
    await expect(
      store.create(randomUUID(), false, undefined, before / 1048576),
    ).rejects.toThrow('BACKUP_STORAGE_LIMIT');
    expect(await store.usage()).toBe(before);
  });
  it('keeps active tasks and live archive descriptors while expiring only old terminal results', async () => {
    const old = new Date(Date.now() - 40 * 86400000);
    const live = await archive(false, 40);
    const records = [];
    for (const [kind, status, result] of [
      ['MAIL_TEST', 'SUCCEEDED', {}],
      ['PANEL_BACKUP', 'SUCCEEDED', { deleted: true }],
      ['MAIL_TEST', 'PENDING', {}],
    ] as const) {
      const id = randomUUID();
      ids.push(id);
      records.push(
        await db.systemTask.create({
          data: {
            id,
            kind,
            status,
            result,
            finishedAt: status === 'PENDING' ? null : old,
            createdAt: old,
          },
        }),
      );
    }
    await cleanOperationHistory(db, 0);
    expect(
      await db.systemTask.count({
        where: { id: { in: records.map((row) => row.id) } },
      }),
    ).toBe(3);
    await cleanOperationHistory(db, 7);
    expect(
      await db.systemTask.findUnique({ where: { id: records[0].id } }),
    ).toBeNull();
    expect(
      await db.systemTask.findUnique({ where: { id: records[1].id } }),
    ).toBeNull();
    expect(
      await db.systemTask.findUnique({ where: { id: records[2].id } }),
    ).not.toBeNull();
    expect(
      await db.systemTask.findUnique({ where: { id: live.id } }),
    ).not.toBeNull();
    await expect(
      access(join(directory, live.id + '.tvxbackup')),
    ).resolves.toBeUndefined();
  });
});
