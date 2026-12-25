import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import {
  constants,
  createReadStream,
  createWriteStream,
  openSync,
} from 'node:fs';
import { lstat, mkdir, open, readdir, unlink } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from '../../configuration/service-environment.crypto';
import { ServiceUnavailableException } from '@nestjs/common';

export const DATABASE_ARCHIVE_MAX_BYTES = 512 * 1024 ** 2;
const readArchive = (file: string) =>
  createReadStream(file, {
    fd: openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)),
    autoClose: true,
  });
export const databaseArchiveId = (id: string) => {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('DATABASE_ARCHIVE_INVALID');
  return id;
};
@Injectable()
export class DatabaseArchiveStore {
  private readonly temporaryFiles = new Set<string>();
  readonly root = resolve(
    process.env.SERVICE_DATABASE_BACKUP_DIRECTORY ||
      join(process.cwd(), 'local-data', 'service-database-backups'),
  );
  private file(id: string, suffix: string) {
    return join(this.root, databaseArchiveId(id) + suffix);
  }
  async directory() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new Error('DATABASE_ARCHIVE_DIRECTORY_INVALID');
  }
  async temporary() {
    await this.directory();
    if (this.temporaryFiles.size >= 6)
      throw new ServiceUnavailableException('DATABASE_BUSY');
    const file = this.file(randomUUID(), '.tmp');
    this.temporaryFiles.add(file);
    try {
      const handle = await open(file, 'wx', 0o600);
      await handle.close();
    } catch (error) {
      this.temporaryFiles.delete(file);
      throw error;
    }
    return file;
  }
  async removeTemporary(file: string) {
    if (
      !file.startsWith(this.root + sep) ||
      !/^[a-f0-9-]{36}\.tmp$/.test(basename(file))
    )
      throw new Error('DATABASE_ARCHIVE_INVALID');
    await unlink(file).catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
    this.temporaryFiles.delete(file);
  }
  async save(databaseId: string, file: string, id = randomUUID()) {
    await this.directory();
    const info = await lstat(file);
    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      info.size > DATABASE_ARCHIVE_MAX_BYTES
    )
      throw new Error('DATABASE_ARCHIVE_LIMIT');
    const key = randomBytes(32),
      iv = randomBytes(12),
      hash = createHash('sha256');
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`database-backup:${databaseId}:${id}`));
    let bytes = 0;
    const measure = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        bytes += chunk.length;
        if (bytes > DATABASE_ARCHIVE_MAX_BYTES)
          return done(new Error('DATABASE_ARCHIVE_LIMIT'));
        hash.update(chunk);
        done(null, chunk);
      },
    });
    try {
      await pipeline(
        readArchive(file),
        measure,
        cipher,
        createWriteStream(this.file(id, '.dbbackup'), {
          flags: 'wx',
          mode: 0o600,
        }),
      );
      const handle = await open(this.file(id, '.dbbackup'), 'r+');
      try {
        await handle.sync();
      } finally {
        await handle.close();
      }
      const metadataEncrypted = encryptServiceEnvironment(
        `database-backup:${databaseId}:${id}`,
        {
          key: key.toString('base64'),
          iv: iv.toString('base64'),
          tag: cipher.getAuthTag().toString('base64'),
        },
      );
      return { id, bytes, sha256: hash.digest('hex'), metadataEncrypted };
    } catch (error) {
      await this.remove(id);
      throw error;
    } finally {
      key.fill(0);
    }
  }
  async verified(
    databaseId: string,
    backup: {
      id: string;
      metadataEncrypted: string;
      sha256: string;
      bytes: bigint | number;
    },
  ) {
    await this.directory();
    const file = this.file(backup.id, '.dbbackup');
    const info = await lstat(file);
    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      info.size > DATABASE_ARCHIVE_MAX_BYTES
    )
      throw new Error('DATABASE_ARCHIVE_INVALID');
    const meta = decryptServiceEnvironment(
      `database-backup:${databaseId}:${backup.id}`,
      backup.metadataEncrypted,
    );
    const decipher = createDecipheriv(
      'aes-256-gcm',
      Buffer.from(meta.key, 'base64'),
      Buffer.from(meta.iv, 'base64'),
    );
    decipher.setAAD(Buffer.from(`database-backup:${databaseId}:${backup.id}`));
    decipher.setAuthTag(Buffer.from(meta.tag, 'base64'));
    const output = await this.temporary();
    const hash = createHash('sha256');
    let bytes = 0;
    try {
      await pipeline(
        readArchive(file),
        decipher,
        new Transform({
          transform(chunk: Buffer, _encoding, done) {
            bytes += chunk.length;
            hash.update(chunk);
            done(null, chunk);
          },
        }),
        createWriteStream(output, { flags: 'w', mode: 0o600 }),
      );
      if (
        bytes !== Number(backup.bytes) ||
        hash.digest('hex') !== backup.sha256
      )
        throw new Error('DATABASE_ARCHIVE_INVALID');
      return output;
    } catch {
      await this.removeTemporary(output);
      throw new Error('DATABASE_ARCHIVE_INVALID');
    }
  }
  async remove(id: string) {
    await unlink(this.file(id, '.dbbackup')).catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
  }
  /** Reconcile only old generated files; retained rows and live plaintext leases always win. */
  async discardOldUnreferenced(
    referenced: (id: string) => Promise<boolean>,
    now = Date.now(),
  ) {
    await this.directory();
    for (const name of (await readdir(this.root)).slice(0, 2000)) {
      const match = /^([a-f0-9-]{36})\.(tmp|dbbackup)$/.exec(name);
      if (!match) continue;
      const file = join(this.root, name);
      if (this.temporaryFiles.has(file)) continue;
      const info = await lstat(file).catch(() => undefined);
      if (
        !info?.isFile() ||
        info.isSymbolicLink() ||
        now - info.mtimeMs < 86400000
      )
        continue;
      if (match[2] === 'dbbackup' && (await referenced(match[1]))) continue;
      await unlink(file).catch((error) => {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      });
    }
  }
}
