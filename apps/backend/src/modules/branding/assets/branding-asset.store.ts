import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { PanelBrandingAssetKind } from '@shared/types';
import { brandingHash } from '../branding.input';
import {
  NORMALIZED_BRANDING_LIMIT,
  normalizeBrandingImage,
} from './branding-image';

@Injectable()
export class BrandingAssetStore {
  private readonly root = resolve(
    process.env.PANEL_BRANDING_DIRECTORY ||
      join(process.cwd(), 'local-data', 'panel-branding'),
  );
  private readonly cache = new Map<string, Promise<Buffer>>();

  private path(kind: PanelBrandingAssetKind, hash: string): string {
    return join(
      this.root,
      `${kind}-${brandingHash(hash)}.${kind === 'icon' ? 'png' : 'webp'}`,
    );
  }

  async upload(
    kind: PanelBrandingAssetKind,
    input: unknown,
  ): Promise<{ hash: string }> {
    const data = await normalizeBrandingImage(input, kind);
    const hash = createHash('sha256').update(data).digest('hex');
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const directory = await lstat(this.root);
    if (!directory.isDirectory() || directory.isSymbolicLink())
      throw new Error('Invalid branding directory');
    let handle;
    try {
      handle = await open(this.path(kind, hash), 'wx', 0o600);
      await handle.writeFile(data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await this.readOriginal(kind, hash);
    } finally {
      await handle?.close();
    }
    return { hash };
  }

  private async readOriginal(
    kind: PanelBrandingAssetKind,
    hash: string,
  ): Promise<Buffer> {
    const path = this.path(kind, hash);
    let handle;
    try {
      const directory = await lstat(this.root);
      const file = await lstat(path);
      if (
        !directory.isDirectory() ||
        directory.isSymbolicLink() ||
        !file.isFile() ||
        file.isSymbolicLink() ||
        file.size > NORMALIZED_BRANDING_LIMIT
      ) {
        throw new Error('Invalid branding file');
      }
      handle = await open(
        path,
        constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
      );
      const data = await handle.readFile();
      if (
        data.length > NORMALIZED_BRANDING_LIMIT ||
        createHash('sha256').update(data).digest('hex') !== hash
      ) {
        throw new Error('Invalid branding file integrity');
      }
      return data;
    } catch {
      throw new NotFoundException('BRANDING_ASSET_NOT_FOUND');
    } finally {
      await handle?.close();
    }
  }

  async assertExists(
    kind: PanelBrandingAssetKind,
    hash: string,
  ): Promise<void> {
    await this.readOriginal(kind, hash);
  }

  image(
    kind: PanelBrandingAssetKind,
    hash: string,
    size: 32 | 180 | 512 = 512,
  ): Promise<Buffer> {
    brandingHash(hash);
    const key = `${kind}:${hash}:${size}`;
    const existing = this.cache.get(key);
    if (existing) return existing;
    const result = this.readOriginal(kind, hash).then((data) =>
      kind === 'icon' && size !== 512
        ? sharp(data).resize(size, size).png().toBuffer()
        : data,
    );
    if (this.cache.size >= 32)
      this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, result);
    void result.catch(() => {
      if (this.cache.get(key) === result) this.cache.delete(key);
    });
    return result;
  }
}
