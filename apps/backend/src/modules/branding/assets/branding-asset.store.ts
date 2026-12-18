import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, lutimes, open, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  PANEL_BRANDING_STORAGE_DEFAULT_BYTES,
  PANEL_BRANDING_STORAGE_MIN_BYTES,
  PANEL_BRANDING_STORAGE_MAX_BYTES,
  PANEL_BRANDING_STORAGE_GRACE_HOURS,
  type PanelBrandingAssetKind,
  type PanelBrandingStorageOverview,
  type PanelBrandingCleanupResult,
} from '@shared/types';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { brandingHash } from '../branding.input';
import {
  NORMALIZED_BRANDING_LIMIT,
  normalizeBrandingImage,
} from './branding-image';
import {
  BrandingStorageFiles,
  type BrandingProtectedAssetReferences,
  type BrandingStoredFile,
} from './storage/branding-storage.files';

export function brandingStorageQuota(
  value = process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES,
): number {
  if (value === undefined || value === '')
    return PANEL_BRANDING_STORAGE_DEFAULT_BYTES;
  const parsed = Number(value);
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(parsed) ||
    parsed < PANEL_BRANDING_STORAGE_MIN_BYTES ||
    parsed > PANEL_BRANDING_STORAGE_MAX_BYTES
  ) {
    throw new Error('Invalid PANEL_BRANDING_STORAGE_LIMIT_BYTES');
  }
  return parsed;
}

@Injectable()
export class BrandingAssetStore {
  private readonly root = resolve(
    process.env.PANEL_BRANDING_DIRECTORY ||
      join(process.cwd(), 'local-data', 'panel-branding'),
  );
  private readonly cache = new Map<string, Promise<Buffer>>();
  private readonly files = new BrandingStorageFiles(this.root);
  private readonly quotaBytes = brandingStorageQuota();
  private revision = 0;

  get storageRevision(): number {
    return this.revision;
  }

  constructor(private readonly prisma: PrismaService) {}

  /** Uploads, GC and branding saves share a database lock across backend processes. */
  withStorageLock<T>(
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 6)::text`;
        return callback(tx);
      },
      { maxWait: 10_000, timeout: 60_000 },
    );
  }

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
    return this.withStorageLock(async () => {
      await this.files.directory(true);
      const path = this.path(kind, hash);
      try {
        await lstat(path);
        await this.readOriginal(kind, hash);
        // Renew the grace period for a deduplicated upload before the form saves its hash.
        const now = new Date();
        await lutimes(path, now, now);
        this.revision += 1;
        return { hash };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      const inventory = await this.files.scan();
      if (inventory.usedBytes + data.length > this.quotaBytes) {
        throw new PayloadTooLargeException('BRANDING_STORAGE_QUOTA_EXCEEDED');
      }
      let handle;
      let created = false;
      try {
        handle = await open(path, 'wx', 0o600);
        created = true;
        await handle.writeFile(data);
      } catch (error) {
        await handle?.close();
        handle = undefined;
        if (created) await unlink(path);
        throw error;
      } finally {
        await handle?.close();
      }
      this.revision += 1;
      return { hash };
    });
  }

  private async inventory(references: BrandingProtectedAssetReferences) {
    const snapshot = await this.files.scan();
    const referenced = snapshot.assets.filter((file) =>
      references[file.kind].includes(file.hash),
    );
    const expiredBefore =
      Date.now() - PANEL_BRANDING_STORAGE_GRACE_HOURS * 60 * 60 * 1000;
    const reclaimable: BrandingStoredFile[] = [];
    for (const file of snapshot.assets) {
      if (
        references[file.kind].includes(file.hash) ||
        file.modifiedAt > expiredBefore
      )
        continue;
      try {
        const data = await this.readOriginal(file.kind, file.hash);
        const metadata = await sharp(data).metadata();
        if (
          file.kind === 'icon'
            ? metadata.format === 'png' &&
              metadata.width === 512 &&
              metadata.height === 512
            : metadata.format === 'webp' &&
              !!metadata.width &&
              !!metadata.height &&
              metadata.width <= (file.kind === 'background' ? 2560 : 1200) &&
              metadata.height <= (file.kind === 'background' ? 1440 : 400)
        ) {
          reclaimable.push(file);
        }
      } catch {
        // Invalid/unknown content needs explicit operator investigation, never automatic deletion.
      }
    }
    const overview: PanelBrandingStorageOverview = {
      quotaBytes: this.quotaBytes,
      usedBytes: snapshot.usedBytes,
      assetCount: snapshot.assets.length,
      referencedBytes: referenced.reduce(
        (total, file) => total + file.bytes,
        0,
      ),
      referencedCount: referenced.length,
      reclaimableBytes: reclaimable.reduce(
        (total, file) => total + file.bytes,
        0,
      ),
      reclaimableCount: reclaimable.length,
      gracePeriodHours: PANEL_BRANDING_STORAGE_GRACE_HOURS,
    };
    return { overview, reclaimable };
  }

  /** Caller holds withStorageLock while collecting current/history references and inspecting files. */
  async storageOverview(
    references: BrandingProtectedAssetReferences,
  ): Promise<PanelBrandingStorageOverview> {
    return (await this.inventory(references)).overview;
  }

  /** Only recognized, intact, old and unreferenced images may be removed; no recursive cleanup. */
  async cleanupStorage(
    references: BrandingProtectedAssetReferences,
  ): Promise<PanelBrandingCleanupResult> {
    const { reclaimable } = await this.inventory(references);
    let deletedBytes = 0;
    let deletedCount = 0;
    for (const file of reclaimable) {
      if (!(await this.files.remove(file))) continue;
      this.revision += 1;
      deletedBytes += file.bytes;
      deletedCount += 1;
      for (const key of this.cache.keys()) {
        if (key.startsWith(`${file.kind}:${file.hash}:`))
          this.cache.delete(key);
      }
    }
    return {
      ...(await this.storageOverview(references)),
      deletedBytes,
      deletedCount,
    };
  }

  private async readOriginal(
    kind: PanelBrandingAssetKind,
    hash: string,
  ): Promise<Buffer> {
    const path = this.path(kind, hash);
    let handle;
    try {
      if (!(await this.files.directory()))
        throw new Error('Missing branding directory');
      const file = await lstat(path);
      if (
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
