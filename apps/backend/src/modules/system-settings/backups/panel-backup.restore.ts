import { createDecipheriv, createHash } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep, dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Pool } from 'pg';
import * as yauzl from 'yauzl';
import type { Entry, ZipFile } from 'yauzl';
import { panelBackupKey } from './panel-backup.store';
import { postgresTool, runPostgres } from './postgres-tools';

const magic = Buffer.from('TYRAVEXBK1');
const limit = 2 * 1024 ** 3;
const zipOpen = (file: string) =>
  new Promise<ZipFile>((accept, reject) =>
    yauzl.open(file, { lazyEntries: true, autoClose: false }, (error, zip) =>
      error || !zip ? reject(new Error('INVALID_BACKUP_ARCHIVE')) : accept(zip),
    ),
  );
const zipStream = (zip: ZipFile, entry: Entry) =>
  new Promise<import('node:stream').Readable>((accept, reject) =>
    zip.openReadStream(entry, (error, stream) =>
      error || !stream
        ? reject(new Error('INVALID_BACKUP_ENTRY'))
        : accept(stream),
    ),
  );
async function entries(zip: ZipFile) {
  return new Promise<Entry[]>((accept, reject) => {
    const result: Entry[] = [];
    let bytes = 0;
    const error = () => reject(new Error('INVALID_BACKUP_ARCHIVE'));
    zip.once('error', error);
    zip.on('entry', (entry: Entry) => {
      const name = entry.fileName;
      bytes += entry.uncompressedSize;
      if (
        result.length >= 20002 ||
        bytes > limit ||
        name.includes('\\') ||
        name.includes('\0') ||
        name.split('/').some((part) => part === '..' || part === '.') ||
        !/^(manifest\.json|database\.dump|assets\/(branding|artwork|plugins)\/[^/].*)$/.test(
          name,
        ) ||
        result.some((item) => item.fileName === name) ||
        ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000
      ) {
        reject(new Error('INVALID_BACKUP_ENTRY'));
        return;
      }
      result.push(entry);
      zip.readEntry();
    });
    zip.once('end', () => {
      zip.removeListener('error', error);
      accept(result);
    });
    zip.readEntry();
  });
}

/** Restore only into an empty database; switching the panel to it is an operator action. */
export async function restorePanelBackup(options: {
  file: string;
  sha256: string;
  databaseUrl: string;
  confirmDatabase: string;
  assetsDirectory?: string;
}) {
  const url = new URL(options.databaseUrl),
    database = decodeURIComponent(url.pathname.slice(1));
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !/^[A-Za-z_][A-Za-z0-9_$-]{0,62}$/.test(database) ||
    database !== options.confirmDatabase ||
    ['postgres', 'template0', 'template1'].includes(database) ||
    !/^[a-f0-9]{64}$/.test(options.sha256)
  )
    throw new Error('RESTORE_TARGET_CONFIRMATION_REQUIRED');
  const pool = new Pool({ connectionString: url.href, max: 1 }),
    connection = await pool.connect();
  let temporary: string | undefined, zip: ZipFile | undefined;
  try {
    const lock = await connection.query<{ acquired: boolean }>(
      'SELECT pg_try_advisory_lock(847203, 2) AS acquired',
    );
    if (!lock.rows[0].acquired) throw new Error('RESTORE_ALREADY_ACTIVE');
    const existing = await connection.query(
      "SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p','v','m','S') LIMIT 1",
    );
    if (existing.rows.length)
      throw new Error('RESTORE_REQUIRES_EMPTY_DATABASE');
    if (
      options.assetsDirectory &&
      (await lstat(resolve(options.assetsDirectory)).then(
        () => true,
        (error) => {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
          throw error;
        },
      ))
    )
      throw new Error('RESTORE_ASSETS_DIRECTORY_EXISTS');
    const handle = await open(
      resolve(options.file),
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    temporary = await mkdtemp(join(tmpdir(), 'tyravex-panel-restore-'));
    const archivePath = join(temporary, 'verified.zip');
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size < 38 || info.size > limit)
        throw new Error('INVALID_BACKUP_FILE');
      const hash = createHash('sha256');
      for await (const chunk of handle.createReadStream({
        start: 0,
        autoClose: false,
      }))
        hash.update(chunk as Buffer);
      if (hash.digest('hex') !== options.sha256)
        throw new Error('BACKUP_CHECKSUM_FAILED');
      const header = Buffer.alloc(22),
        tag = Buffer.alloc(16);
      await handle.read(header, 0, 22, 0);
      await handle.read(tag, 0, 16, info.size - 16);
      if (!header.subarray(0, 10).equals(magic))
        throw new Error('INVALID_BACKUP_FILE');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        panelBackupKey(),
        header.subarray(10),
      );
      decipher.setAAD(magic);
      decipher.setAuthTag(tag);
      await pipeline(
        handle.createReadStream({
          start: 22,
          end: info.size - 17,
          autoClose: false,
        }),
        decipher,
        createWriteStream(archivePath, { flags: 'wx', mode: 0o600 }),
      );
    } finally {
      await handle.close();
    }
    zip = await zipOpen(archivePath);
    const files = await entries(zip);
    const manifestEntry = files.find(
        (file) => file.fileName === 'manifest.json',
      ),
      dump = files.find((file) => file.fileName === 'database.dump');
    if (!manifestEntry || !dump || manifestEntry.uncompressedSize > 4096)
      throw new Error('INVALID_BACKUP_MANIFEST');
    const chunks: Buffer[] = [];
    for await (const chunk of await zipStream(zip, manifestEntry))
      chunks.push(chunk as Buffer);
    const manifest: unknown = JSON.parse(
      Buffer.concat(chunks).toString('utf8'),
    );
    if (
      !manifest ||
      typeof manifest !== 'object' ||
      !('format' in manifest) ||
      manifest.format !== 'tyravex.panel-backup.v1'
    )
      throw new Error('INVALID_BACKUP_MANIFEST');
    const tool = await postgresTool('pg_restore', url.href);
    const child = runPostgres(tool, [
      '--no-owner',
      '--no-privileges',
      '--exit-on-error',
      '--single-transaction',
      '--dbname',
      database,
      ...(tool.source === 'docker'
        ? ['--username', decodeURIComponent(url.username)]
        : []),
    ]);
    child.stdout.resume();
    child.stderr.resume();
    const completion = new Promise<void>((accept, reject) => {
      child.once('error', reject);
      child.once('close', (code) =>
        code === 0 ? accept() : reject(new Error('POSTGRES_RESTORE_FAILED')),
      );
    });
    void completion.catch(() => undefined);
    const timeout = setTimeout(() => child.kill(), 10 * 60000);
    timeout.unref();
    try {
      await pipeline(await zipStream(zip, dump), child.stdin);
      await completion;
    } finally {
      clearTimeout(timeout);
      child.kill();
    }
    // Restored credentials must not revive old sessions or queued deliveries.
    await connection.query('BEGIN');
    try {
      await connection.query(
        'UPDATE "Session" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "revokedAt" IS NULL',
      );
      await connection.query(
        'UPDATE "AuthenticationChallenge" SET "consumedAt"=CURRENT_TIMESTAMP WHERE "consumedAt" IS NULL',
      );
      await connection.query(
        'UPDATE "SystemTask" SET "status"=\'FAILED\', "errorCode"=\'SYSTEM_TASK_INTERRUPTED\', "encryptedPayload"=NULL, "finishedAt"=CURRENT_TIMESTAMP WHERE "status" IN (\'PENDING\',\'RUNNING\')',
      );
      await connection.query(
        'UPDATE "SystemConfiguration" SET "value"=jsonb_set("value",\'{enabled}\',\'false\'::jsonb), "version"="version"+1 WHERE "section" IN (\'backups\',\'alerts\',\'mail\')',
      );
      await connection.query('COMMIT');
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    }
    if (options.assetsDirectory) {
      const root = resolve(options.assetsDirectory);
      await mkdir(root, { mode: 0o700 });
      for (const file of files.filter(
        (file) =>
          file.fileName.startsWith('assets/') && !file.fileName.endsWith('/'),
      )) {
        const output = resolve(root, file.fileName.slice(7));
        if (!output.startsWith(root + sep))
          throw new Error('INVALID_BACKUP_ENTRY');
        await mkdir(dirname(output), { recursive: true, mode: 0o700 });
        await pipeline(
          await zipStream(zip, file),
          createWriteStream(output, { flags: 'wx', mode: 0o600 }),
        );
      }
    }
    return {
      restored: true,
      database,
      assetFiles: files.filter((file) => file.fileName.startsWith('assets/'))
        .length,
      sessionsRevoked: true,
    };
  } finally {
    zip?.close();
    await connection
      .query('SELECT pg_advisory_unlock(847203, 2)')
      .catch(() => undefined);
    connection.release();
    await pool.end();
    if (temporary) {
      const target = resolve(temporary);
      if (target.startsWith(resolve(tmpdir()) + sep + 'tyravex-panel-restore-'))
        await rm(target, { recursive: true, force: true });
    }
  }
}
