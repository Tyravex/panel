import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import type { ProjectFile } from './project-files.manifest';

@Injectable()
export class ProjectFilesStore {
  private readonly root = resolve(
    process.env.SERVICE_PROJECT_FILES_DIRECTORY ||
      join(process.cwd(), 'local-data', 'service-projects'),
  );
  private async directory(serviceId: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(serviceId))
      throw new ServiceUnavailableException('Invalid project storage identity');
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const directory = join(this.root, serviceId);
    await mkdir(directory, { mode: 0o700 }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
      },
    );
    for (const path of [this.root, directory]) {
      const info = await lstat(path);
      if (!info.isDirectory() || info.isSymbolicLink())
        throw new ServiceUnavailableException('Unsafe project storage');
    }
    return directory;
  }
  async put(serviceId: string, content: Buffer) {
    const sha256 = createHash('sha256').update(content).digest('hex');
    const path = join(await this.directory(serviceId), sha256);
    let file;
    try {
      file = await open(
        path,
        constants.O_WRONLY |
          constants.O_CREAT |
          constants.O_EXCL |
          (constants.O_NOFOLLOW ?? 0),
        0o600,
      );
      await file.writeFile(content);
      await file.sync();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
        throw new ServiceUnavailableException('Project storage write failed');
    } finally {
      await file?.close();
    }
    return sha256;
  }
  async read(serviceId: string, entry: ProjectFile) {
    if (!/^[a-f0-9]{64}$/.test(entry.sha256))
      throw new ServiceUnavailableException('Invalid project digest');
    const path = join(await this.directory(serviceId), entry.sha256);
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size !== entry.size)
      throw new ServiceUnavailableException('Project data unavailable');
    const file = await open(
      path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    try {
      const content = await file.readFile();
      if (
        content.length !== entry.size ||
        createHash('sha256').update(content).digest('hex') !== entry.sha256
      )
        throw new ServiceUnavailableException('Project integrity check failed');
      return content;
    } finally {
      await file.close();
    }
  }
  /** Called only while the Service row is locked; currently referenced blobs are retained. */
  async prune(serviceId: string, retained: Set<string>) {
    const directory = await this.directory(serviceId);
    for (const entry of await readdir(directory, { withFileTypes: true }))
      if (
        entry.isFile() &&
        /^[a-f0-9]{64}$/.test(entry.name) &&
        !retained.has(entry.name)
      )
        await unlink(join(directory, entry.name));
  }
}
