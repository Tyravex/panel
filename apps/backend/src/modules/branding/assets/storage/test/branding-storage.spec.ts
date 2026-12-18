import { createHash } from 'node:crypto';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  PANEL_BRANDING_STORAGE_MIN_BYTES,
  type PanelBrandingAssetKind,
} from '@shared/types';
import {
  BrandingAssetStore,
  brandingStorageQuota,
} from '../../branding-asset.store';
import { normalizeBrandingImage } from '../../branding-image';
import { brandingStoragePrismaFake } from '../../test/branding-storage-prisma.fake';
import { BrandingStorageService } from '../branding-storage.service';

describe('Branding quota and explicit safe cleanup', () => {
  const originalDirectory = process.env.PANEL_BRANDING_DIRECTORY;
  const originalQuota = process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES;
  let root: string;
  let directory: string;
  let store: BrandingAssetStore;
  let storage: BrandingStorageService;
  let database: ReturnType<typeof brandingStoragePrismaFake>;
  const image = (color = '#7791ff') =>
    sharp({ create: { width: 60, height: 40, channels: 4, background: color } })
      .png()
      .toBuffer();
  const file = (kind: PanelBrandingAssetKind, hash: string) =>
    join(directory, `${kind}-${hash}.${kind === 'icon' ? 'png' : 'webp'}`);
  const age = async (path: string) => {
    const date = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(path, date, date);
  };
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'tyravex-branding-storage-'));
    directory = join(root, 'assets');
    process.env.PANEL_BRANDING_DIRECTORY = directory;
    process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES = String(
      PANEL_BRANDING_STORAGE_MIN_BYTES,
    );
    database = brandingStoragePrismaFake();
    store = new BrandingAssetStore(database.prisma);
    storage = new BrandingStorageService(store);
  });
  afterEach(async () => {
    if (originalDirectory === undefined)
      delete process.env.PANEL_BRANDING_DIRECTORY;
    else process.env.PANEL_BRANDING_DIRECTORY = originalDirectory;
    if (originalQuota === undefined)
      delete process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES;
    else process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES = originalQuota;
    if (
      !resolve(root).startsWith(
        join(resolve(tmpdir()), 'tyravex-branding-storage-'),
      )
    )
      throw new Error('Unexpected test path');
    await rm(root, { recursive: true, force: true });
  });

  it('uses a bounded configurable quota and rejects invalid settings', () => {
    expect(brandingStorageQuota('')).toBe(100 * 1024 * 1024);
    expect(brandingStorageQuota(String(10 * 1024 * 1024))).toBe(
      10 * 1024 * 1024,
    );
    for (const value of [
      '1',
      '-1',
      'Infinity',
      '1e9',
      '1024.5',
      String(2 * 1024 * 1024 * 1024),
    ])
      expect(() => brandingStorageQuota(value)).toThrow(
        'PANEL_BRANDING_STORAGE_LIMIT_BYTES',
      );
  });

  it('does not create directories or delete files when reading an empty storage overview', async () => {
    expect(await storage.overview()).toEqual({
      quotaBytes: PANEL_BRANDING_STORAGE_MIN_BYTES,
      usedBytes: 0,
      assetCount: 0,
      referencedBytes: 0,
      referencedCount: 0,
      reclaimableBytes: 0,
      reclaimableCount: 0,
      gracePeriodHours: 24,
    });
    await expect(lstat(directory)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(database.tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it('serializes competing uploads across store instances so quota cannot be overbooked', async () => {
    const first = await image('#ff0000'),
      second = await image('#00ff00');
    const maximum = Math.max(
      (await normalizeBrandingImage(first, 'logo')).length,
      (await normalizeBrandingImage(second, 'logo')).length,
    );
    await mkdir(directory);
    await writeFile(
      join(directory, 'operator-owned.bin'),
      Buffer.alloc(PANEL_BRANDING_STORAGE_MIN_BYTES - maximum),
    );
    const otherProcess = new BrandingAssetStore(database.prisma);
    const results = await Promise.allSettled([
      store.upload('logo', first),
      otherProcess.upload('logo', second),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const failed = results.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(failed.reason).toMatchObject({
      message: 'BRANDING_STORAGE_QUOTA_EXCEEDED',
    });
    expect((await storage.overview()).usedBytes).toBeLessThanOrEqual(
      PANEL_BRANDING_STORAGE_MIN_BYTES,
    );
    expect(database.tx.$queryRaw).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.stringContaining('pg_advisory_xact_lock(847201, 6)'),
      ]),
    );
  });

  it('allows deduplication at the quota limit and renews the form-save grace period', async () => {
    const input = await image();
    const { hash } = await store.upload('logo', input);
    const bytes = (await lstat(file('logo', hash))).size;
    await age(file('logo', hash));
    await writeFile(
      join(directory, 'operator-owned.bin'),
      Buffer.alloc(PANEL_BRANDING_STORAGE_MIN_BYTES - bytes),
    );
    expect((await storage.overview()).reclaimableCount).toBe(1);
    expect(await store.upload('logo', input)).toEqual({ hash });
    expect((await storage.overview()).reclaimableCount).toBe(0);
    expect((await storage.cleanup(7)).deletedCount).toBe(0);
  });

  it('preserves current and every historical reference and deletes only old normalized orphans', async () => {
    const current = await store.upload('logo', await image('#ff0000'));
    const history = await store.upload('icon', await image('#00ff00'));
    const orphan = await store.upload('background', await image('#0000ff'));
    const fresh = await store.upload('logo', await image('#ff00ff'));
    await Promise.all([
      age(file('logo', current.hash)),
      age(file('icon', history.hash)),
      age(file('background', orphan.hash)),
    ]);
    database.tx.panelBrandingSettings.findUnique.mockResolvedValue({
      logoHash: current.hash,
      iconHash: null,
      loginBackgroundHash: null,
    });
    database.tx.panelBrandingHistory.findMany.mockResolvedValue([
      { logoHash: null, iconHash: history.hash, loginBackgroundHash: null },
    ]);
    await writeFile(join(directory, 'notes.txt'), 'operator-owned');
    const malformed = Buffer.from('not normalized image');
    const malformedHash = createHash('sha256').update(malformed).digest('hex');
    await writeFile(file('logo', malformedHash), malformed);
    await age(file('logo', malformedHash));
    const preview = await storage.overview();
    await store.image('background', orphan.hash);
    expect(preview).toMatchObject({ referencedCount: 2, reclaimableCount: 1 });
    expect(database.tx.panelBrandingHistory.findMany).toHaveBeenCalledWith({
      select: { logoHash: true, iconHash: true, loginBackgroundHash: true },
    });
    const result = await storage.cleanup(7);
    expect(result).toMatchObject({
      deletedCount: 1,
      deletedBytes: preview.reclaimableBytes,
      reclaimableCount: 0,
      referencedCount: 2,
    });
    await expect(lstat(file('background', orphan.hash))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(store.image('background', orphan.hash)).rejects.toThrow(
      'BRANDING_ASSET_NOT_FOUND',
    );
    for (const path of [
      file('logo', current.hash),
      file('icon', history.hash),
      file('logo', fresh.hash),
      file('logo', malformedHash),
      join(directory, 'notes.txt'),
    ])
      expect((await lstat(path)).isFile()).toBe(true);
    expect(database.tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 7,
        action: 'PANEL_BRANDING_STORAGE_CLEANED',
        targetType: 'PANEL_SETTING',
        targetId: 'branding-storage',
        metadata: {
          cleanupId: expect.any(String) as unknown,
          deletedCount: 1,
          deletedBytes: preview.reclaimableBytes,
        },
      },
    });
    expect(JSON.stringify(result)).not.toContain(directory);
  });

  it('fails closed without history schema instead of deleting an old asset', async () => {
    const { hash } = await store.upload('logo', await image());
    await age(file('logo', hash));
    database.tx.panelBrandingHistory.findMany.mockRejectedValue({
      code: 'P2021',
    });
    await expect(storage.cleanup(7)).rejects.toThrow(
      'BRANDING_MIGRATION_REQUIRED',
    );
    expect((await lstat(file('logo', hash))).isFile()).toBe(true);
    expect(database.tx.adminAuditLog.create).not.toHaveBeenCalled();
  });

  it('does not delete assets if the durable intent cannot be committed', async () => {
    const { hash } = await store.upload('logo', await image());
    await age(file('logo', hash));
    database.tx.adminAuditLog.create.mockRejectedValueOnce(
      new Error('/private/host/audit failure'),
    );
    await expect(storage.cleanup(7)).rejects.toThrow(
      'BRANDING_STORAGE_CLEANUP_FAILED',
    );
    expect((await lstat(file('logo', hash))).isFile()).toBe(true);
    expect(database.tx.adminAuditLog.create).toHaveBeenCalledTimes(1);
  });

  it('does not delete assets when committing the intent transaction fails', async () => {
    const { hash } = await store.upload('logo', await image());
    await age(file('logo', hash));
    const execute = database.transaction.getMockImplementation()!;
    database.transaction.mockImplementationOnce(async (callback) => {
      await execute(callback);
      throw new Error('Commit failure');
    });
    await expect(storage.cleanup(7)).rejects.toThrow(
      'BRANDING_STORAGE_CLEANUP_FAILED',
    );
    expect((await lstat(file('logo', hash))).isFile()).toBe(true);
  });

  it('retains the committed intent and records an uncertain failure if completion auditing fails', async () => {
    const { hash } = await store.upload('logo', await image());
    await age(file('logo', hash));
    database.tx.adminAuditLog.create
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('/private/host/result failure'))
      .mockResolvedValueOnce({});
    await expect(storage.cleanup(7)).rejects.toThrow(
      'BRANDING_STORAGE_CLEANUP_FAILED',
    );
    const [intent, completed, failure] =
      database.tx.adminAuditLog.create.mock.calls.map(([input]) => input.data);
    expect(intent).toMatchObject({
      actorId: 7,
      action: 'PANEL_BRANDING_STORAGE_CLEANUP_REQUESTED',
      metadata: {
        cleanupId: expect.any(String) as unknown,
        plannedCount: 1,
        plannedBytes: expect.any(Number) as unknown,
      },
    });
    expect(completed.metadata.cleanupId).toBe(intent.metadata.cleanupId);
    expect(failure).toMatchObject({
      action: 'PANEL_BRANDING_STORAGE_CLEANUP_FAILED',
      metadata: {
        cleanupId: intent.metadata.cleanupId,
        errorCode: 'BRANDING_STORAGE_CLEANUP_FAILED',
      },
    });
    expect(failure.metadata).not.toHaveProperty('deletedCount');
    expect(JSON.stringify(failure)).not.toContain('/private/host');
    await expect(lstat(file('logo', hash))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('re-reads protected references after committing the intent', async () => {
    const { hash } = await store.upload('logo', await image());
    await age(file('logo', hash));
    database.tx.adminAuditLog.create.mockImplementationOnce(() => {
      database.tx.panelBrandingHistory.findMany.mockResolvedValue([
        { logoHash: hash, iconHash: null, loginBackgroundHash: null },
      ]);
      return Promise.resolve({});
    });
    expect((await storage.cleanup(7)).deletedCount).toBe(0);
    expect((await lstat(file('logo', hash))).isFile()).toBe(true);
  });

  it('shares and briefly caches expensive overviews but invalidates them after uploads and cleanup', async () => {
    await Promise.all([
      storage.overview(),
      storage.overview(),
      storage.overview(),
    ]);
    expect(database.transaction).toHaveBeenCalledTimes(1);
    await storage.overview();
    expect(database.transaction).toHaveBeenCalledTimes(1);
    const { hash } = await store.upload('logo', await image());
    expect((await storage.overview()).assetCount).toBe(1);
    const reads = database.tx.panelBrandingHistory.findMany.mock.calls.length;
    await age(file('logo', hash));
    expect((await storage.cleanup(7)).deletedCount).toBe(1);
    expect((await storage.overview()).assetCount).toBe(0);
    expect(
      database.tx.panelBrandingHistory.findMany.mock.calls.length,
    ).toBeGreaterThan(reads);
  });

  it('never traverses a symlinked root or ancestor, even to create a storage directory', async () => {
    const outside = join(root, 'protected');
    await mkdir(outside);
    await writeFile(join(outside, 'keep.txt'), 'protected');
    const linked = join(root, 'linked');
    await symlink(
      outside,
      linked,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    for (const path of [linked, join(linked, 'nested-assets')]) {
      process.env.PANEL_BRANDING_DIRECTORY = path;
      const unsafe = new BrandingAssetStore(database.prisma);
      await expect(unsafe.upload('logo', await image())).rejects.toThrow(
        'BRANDING_STORAGE_UNAVAILABLE',
      );
      await expect(
        new BrandingStorageService(unsafe).cleanup(7),
      ).rejects.toThrow('BRANDING_STORAGE_UNAVAILABLE');
    }
    expect(await readdir(outside)).toEqual(['keep.txt']);
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('protected');
  });

  it('ignores a junction named as an asset and never recursively touches its target', async () => {
    await mkdir(directory);
    const outside = join(root, 'protected');
    await mkdir(outside);
    await writeFile(join(outside, 'keep.txt'), 'protected');
    const hash = 'a'.repeat(64);
    await symlink(
      outside,
      file('logo', hash),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    expect((await storage.cleanup(7)).deletedCount).toBe(0);
    await expect(store.assertExists('logo', hash)).rejects.toThrow(
      'BRANDING_ASSET_NOT_FOUND',
    );
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('protected');
    expect((await lstat(file('logo', hash))).isSymbolicLink()).toBe(true);
  });
});
