import { ServiceUnavailableException } from '@nestjs/common';
import { lstat, mkdir, readdir, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { PanelBrandingAssetKind } from '@shared/types';

export interface BrandingStoredFile {
  name: string;
  kind: PanelBrandingAssetKind;
  hash: string;
  bytes: number;
  modifiedAt: number;
  inode: number;
  device: number;
}
export type BrandingProtectedAssetReferences = Record<
  PanelBrandingAssetKind,
  readonly string[]
>;

const filename = /^(logo|icon|background)-([a-f0-9]{64})\.(webp|png)$/;

/** Never traverse symlinks/junctions or recursively remove administrator-owned directories. */
export class BrandingStorageFiles {
  constructor(readonly root: string) {}

  async directory(create = false): Promise<boolean> {
    let existing = this.root;
    while (true) {
      try {
        const info = await lstat(existing);
        if (!info.isDirectory() || info.isSymbolicLink()) {
          throw new ServiceUnavailableException('BRANDING_STORAGE_UNAVAILABLE');
        }
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        const parent = dirname(existing);
        if (parent === existing)
          throw new ServiceUnavailableException('BRANDING_STORAGE_UNAVAILABLE');
        existing = parent;
      }
    }
    // Inspect ancestors directly: realpath equality incorrectly rejects legitimate Windows 8.3 aliases.
    for (let ancestor = dirname(existing); ; ancestor = dirname(ancestor)) {
      const info = await lstat(ancestor);
      if (!info.isDirectory() || info.isSymbolicLink())
        throw new ServiceUnavailableException('BRANDING_STORAGE_UNAVAILABLE');
      if (dirname(ancestor) === ancestor) break;
    }
    if (existing !== this.root) {
      if (!create) return false;
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      return this.directory();
    }
    return true;
  }

  async scan(): Promise<{ usedBytes: number; assets: BrandingStoredFile[] }> {
    if (!(await this.directory())) return { usedBytes: 0, assets: [] };
    let usedBytes = 0;
    const assets: BrandingStoredFile[] = [];
    for (const name of await readdir(this.root)) {
      const info = await lstat(join(this.root, name));
      if (!info.isFile() || info.isSymbolicLink()) continue;
      // Unknown files consume quota but are never candidates for deletion.
      usedBytes += info.size;
      const match = filename.exec(name);
      if (
        !match ||
        (match[1] === 'icon' ? match[3] !== 'png' : match[3] !== 'webp')
      )
        continue;
      assets.push({
        name,
        kind: match[1] as PanelBrandingAssetKind,
        hash: match[2],
        bytes: info.size,
        modifiedAt: info.mtimeMs,
        inode: info.ino,
        device: info.dev,
      });
    }
    return { usedBytes, assets };
  }

  async remove(file: BrandingStoredFile): Promise<boolean> {
    if (!(await this.directory())) return false;
    const path = join(this.root, file.name);
    const current = await lstat(path);
    if (
      !current.isFile() ||
      current.isSymbolicLink() ||
      current.ino !== file.inode ||
      current.dev !== file.device ||
      current.size !== file.bytes ||
      current.mtimeMs !== file.modifiedAt
    )
      return false;
    await unlink(path);
    return true;
  }
}
