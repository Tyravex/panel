import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

@Injectable()
export class ArtworkStore {
  private readonly root = resolve(
    process.env.ARTWORK_DIRECTORY ||
      join(process.cwd(), 'local-data', 'artwork'),
  );
  async normalize(input: Buffer) {
    if (
      !Buffer.isBuffer(input) ||
      !input.length ||
      input.length > 5 * 1024 * 1024
    )
      throw new BadRequestException('INVALID_ARTWORK_SIZE');
    try {
      const image = sharp(input, {
        limitInputPixels: 16_000_000,
        failOn: 'warning',
      });
      const metadata = await image.metadata();
      if (
        !['png', 'jpeg', 'webp'].includes(metadata.format ?? '') ||
        (metadata.pages ?? 1) !== 1
      )
        throw new Error();
      const { data, info } = await image
        .rotate()
        .resize({
          width: 2560,
          height: 1440,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({
          quality: 90,
          lossless:
            metadata.format === 'png' &&
            metadata.width === 64 &&
            metadata.height === 64,
        })
        .toBuffer({ resolveWithObject: true });
      if (data.length > 5 * 1024 * 1024)
        throw new Error('Normalized artwork exceeds limit');
      return {
        data,
        sha256: createHash('sha256').update(data).digest('hex'),
        bytes: data.length,
        width: info.width,
        height: info.height,
        mime: 'image/webp',
      };
    } catch {
      throw new BadRequestException('INVALID_ARTWORK_IMAGE');
    }
  }
  private async directory() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const stat = await lstat(this.root);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error('Invalid artwork directory');
  }
  async put(hash: string, data: Buffer) {
    await this.directory();
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid artwork hash');
    let handle;
    try {
      handle = await open(join(this.root, `${hash}.webp`), 'wx', 0o600);
      await handle.writeFile(data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await this.read(hash);
    } finally {
      await handle?.close();
    }
  }
  async read(hash: string) {
    await this.directory();
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid artwork hash');
    const path = join(this.root, `${hash}.webp`);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 5 * 1024 * 1024)
      throw new Error('Invalid artwork file');
    const handle = await open(
      path,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    try {
      const data = await handle.readFile();
      if (createHash('sha256').update(data).digest('hex') !== hash)
        throw new Error('Artwork integrity failure');
      return data;
    } finally {
      await handle.close();
    }
  }
}
