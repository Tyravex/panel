import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import {
  constants,
  createReadStream,
  createWriteStream,
  openSync,
} from 'node:fs';
import {
  appendFile,
  lstat,
  mkdir,
  open,
  readdir,
  rename,
  stat,
  unlink,
} from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform, Readable } from 'node:stream';
import JSZip from 'jszip';
import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  postgresDatabaseArgs,
  postgresTool,
  runPostgres,
} from './postgres-tools';

const magic = Buffer.from('TYRAVEXBK1');
function lazyBackupFile(file: string) {
  let input: ReturnType<typeof createReadStream> | null = null;
  return new Readable({
    read() {
      if (input) {
        input.resume();
        return;
      }
      input = createReadStream(file, {
        fd: openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)),
        autoClose: true,
      });
      input.on('data', (chunk) => {
        if (!this.push(chunk)) input?.pause();
      });
      input.on('end', () => this.push(null));
      input.on('error', (error) => this.destroy(error));
    },
    destroy(error, callback) {
      input?.destroy();
      callback(error);
    },
  });
}
export function panelBackupKey() {
  const raw = process.env.PANEL_BACKUP_KEY ?? '',
    key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw)
    throw new Error('BACKUP_KEY_REQUIRED');
  return key;
}
@Injectable()
export class PanelBackupStore {
  readonly root: string;
  constructor(
    @Optional() @Inject('PANEL_BACKUP_OPTIONS') options?: { root: string },
  ) {
    this.root = resolve(
      options?.root ||
        process.env.PANEL_BACKUP_DIRECTORY ||
        join(process.cwd(), 'local-data', 'panel-backups'),
    );
  }
  private readonly maxBytes = Math.min(
    2 * 1024 ** 3,
    Math.max(
      1024 ** 2,
      Number(process.env.PANEL_BACKUP_MAX_BYTES) || 512 * 1024 ** 2,
    ),
  );
  private file(id: string, suffix = '.tvxbackup') {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('INVALID_BACKUP_ID');
    return join(this.root, id + suffix);
  }
  private async directory() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new Error('INVALID_BACKUP_DIRECTORY');
  }
  async usage() {
    await this.directory();
    let bytes = 0;
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (!entry.name.endsWith('.tvxbackup') && !entry.name.endsWith('.tmp'))
        continue;
      const info = await lstat(join(this.root, entry.name)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        },
      );
      if (info?.isFile() && !info.isSymbolicLink()) bytes += info.size;
    }
    return bytes;
  }
  private readinessCache?: {
    until: number;
    value: Promise<{
      keyReady: boolean;
      toolSource: string | null;
      ready: boolean;
      maxBytes: number;
    }>;
  };
  readiness() {
    if (this.readinessCache && this.readinessCache.until > Date.now())
      return this.readinessCache.value;
    const value = this.checkReadiness();
    this.readinessCache = { until: Date.now() + 30000, value };
    return value;
  }
  private async checkReadiness() {
    let keyReady = false;
    try {
      panelBackupKey();
      keyReady = true;
    } catch {
      /* No secret values leave this service. */
    }
    let toolSource: string | null = null;
    try {
      // A backup is only operationally ready when its restore client is available too.
      const [dump] = await Promise.all([
        postgresTool('pg_dump', process.env.DATABASE_URL ?? ''),
        postgresTool('pg_restore', process.env.DATABASE_URL ?? ''),
      ]);
      toolSource = dump.source;
    } catch {
      /* Setup explains missing prerequisites. */
    }
    return {
      keyReady,
      toolSource,
      ready: keyReady && !!toolSource,
      maxBytes: this.maxBytes,
    };
  }
  async create(
    id: string,
    includeAssets: boolean,
    signal?: AbortSignal,
    storageLimitMb: number | null = null,
  ) {
    await this.directory();
    const remaining =
      storageLimitMb === null
        ? Infinity
        : storageLimitMb * 1048576 - (await this.usage());
    if (remaining < magic.length + 28) throw new Error('BACKUP_STORAGE_LIMIT');
    const key = panelBackupKey(),
      raw = process.env.DATABASE_URL ?? '',
      tool = await postgresTool('pg_dump', raw);
    const child = runPostgres(tool, [
      '--format=custom',
      '--no-owner',
      '--no-privileges',
      '--no-password',
      ...postgresDatabaseArgs(tool, raw),
    ]);
    child.stdin.end();
    child.stderr.resume();
    const finished = new Promise<void>((accept, reject) => {
      child.once('error', reject);
      child.once('close', (code) =>
        code === 0 ? accept() : reject(new Error('POSTGRES_DUMP_FAILED')),
      );
    });
    void finished.catch(() => undefined);
    const zip = new JSZip(),
      resources: { destroy: () => unknown }[] = [];
    let bytes = 0,
      files = 0;
    const count = new Transform({
      transform: (chunk: Buffer, _encoding, callback) => {
        bytes += chunk.length;
        callback(
          bytes > this.maxBytes ? new Error('BACKUP_SIZE_LIMIT') : null,
          chunk,
        );
      },
    });
    void finished.catch((error) => count.destroy(error as Error));
    const timeout = setTimeout(() => {
      child.kill();
      count.destroy(new Error('BACKUP_TIMEOUT'));
    }, 10 * 60000);
    timeout.unref();
    zip.file('database.dump', child.stdout.pipe(count), { binary: true });
    const temporary = this.file(id, '.tmp');
    try {
      if (includeAssets) {
        const roots = [
          [
            'branding',
            resolve(
              process.env.PANEL_BRANDING_DIRECTORY ||
                join(process.cwd(), 'local-data/panel-branding'),
            ),
          ],
          [
            'artwork',
            resolve(
              process.env.ARTWORK_DIRECTORY ||
                join(process.cwd(), 'local-data/artwork'),
            ),
          ],
          [
            'plugins',
            resolve(
              process.env.TYRAVEX_PLUGIN_STORAGE_DIR ||
                join(process.cwd(), 'storage/plugins'),
            ),
          ],
        ];
        for (const [name, root] of roots) {
          const walk = async (directory: string) => {
            let entries;
            try {
              entries = await readdir(directory, { withFileTypes: true });
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
              throw error;
            }
            for (const entry of entries) {
              if (signal?.aborted) throw new Error('BACKUP_CANCELLED');
              const file = join(directory, entry.name),
                info = await lstat(file);
              if (info.isSymbolicLink())
                throw new Error('BACKUP_SYMLINK_REJECTED');
              if (info.isDirectory()) {
                await walk(file);
                continue;
              }
              if (!info.isFile()) continue;
              files++;
              bytes += info.size;
              if (files > 20000 || bytes > this.maxBytes)
                throw new Error('BACKUP_SIZE_LIMIT');
              const rel = relative(root, file);
              if (rel.startsWith('..') || rel.includes('\0'))
                throw new Error('INVALID_BACKUP_PATH');
              const stream = lazyBackupFile(file);
              resources.push(stream);
              zip.file(`assets/${name}/${rel.split(sep).join('/')}`, stream, {
                binary: true,
              });
            }
          };
          const rootInfo = await lstat(root).catch(() => null);
          if (rootInfo?.isSymbolicLink())
            throw new Error('BACKUP_SYMLINK_REJECTED');
          await walk(root);
        }
      }
      zip.file(
        'manifest.json',
        JSON.stringify({
          format: 'tyravex.panel-backup.v1',
          createdAt: new Date().toISOString(),
          assetsIncluded: includeAssets,
          assetFiles: files,
        }),
      );
      const iv = randomBytes(12),
        cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(magic);
      const output = createWriteStream(temporary, { flags: 'wx', mode: 0o600 });
      output.write(Buffer.concat([magic, iv]));
      const archive = zip.generateNodeStream({
        type: 'nodebuffer',
        streamFiles: true,
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      let archiveBytes = magic.length + 28;
      const quota = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          archiveBytes += chunk.length;
          callback(
            archiveBytes > remaining ? new Error('BACKUP_STORAGE_LIMIT') : null,
            chunk,
          );
        },
      });
      await pipeline(archive, cipher, quota, output, { signal });
      await finished;
      await appendFile(temporary, cipher.getAuthTag());
      const info = await stat(temporary),
        digest = createHash('sha256');
      for await (const chunk of createReadStream(temporary))
        digest.update(chunk as Buffer);
      await rename(temporary, this.file(id));
      return {
        id,
        bytes: info.size,
        sha256: digest.digest('hex'),
        assetsIncluded: includeAssets,
        assetFiles: files,
        fileName: basename(this.file(id)),
      };
    } finally {
      resources.forEach((resource) => resource.destroy());
      count.destroy();
      child.kill();
      clearTimeout(timeout);
      await unlink(temporary).catch(() => undefined);
    }
  }
  async stream(id: string) {
    await this.directory();
    const handle = await open(
      this.file(id),
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    if (!(await handle.stat()).isFile()) {
      await handle.close();
      throw new Error('INVALID_BACKUP_FILE');
    }
    return handle.createReadStream();
  }
  async remove(id: string) {
    await this.directory();
    await unlink(this.file(id));
  }
  async verify(id: string, sha256: string) {
    const input = await this.stream(id),
      hash = createHash('sha256');
    for await (const chunk of input) hash.update(chunk as Buffer);
    if (hash.digest('hex') !== sha256)
      throw new Error('BACKUP_CHECKSUM_FAILED');
    const file = this.file(id),
      info = await stat(file);
    if (info.size < magic.length + 12 + 16)
      throw new Error('INVALID_BACKUP_FILE');
    const handle = await open(
      file,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    try {
      const header = Buffer.alloc(magic.length + 12),
        tag = Buffer.alloc(16);
      await handle.read(header, 0, header.length, 0);
      await handle.read(tag, 0, tag.length, info.size - 16);
      if (!header.subarray(0, magic.length).equals(magic))
        throw new Error('INVALID_BACKUP_FILE');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        panelBackupKey(),
        header.subarray(magic.length),
      );
      decipher.setAAD(magic);
      decipher.setAuthTag(tag);
      await pipeline(
        createReadStream(file, { start: header.length, end: info.size - 17 }),
        decipher,
        new Transform({
          transform: (_chunk, _encoding, callback) => callback(),
        }),
      );
      return { verified: true, bytes: info.size };
    } finally {
      await handle.close();
    }
  }
}
