import { randomUUID } from 'node:crypto';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { PANEL_BRANDING_STORAGE_MIN_BYTES } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { BrandingAssetStore } from '../../branding-asset.store';
import { normalizeBrandingImage } from '../../branding-image';
import { BrandingStorageService } from '../branding-storage.service';

const databaseUrl = requireIntegrationDatabase();
const directoryPrefix = 'tyravex-branding-storage-postgres-';

describe('Branding storage PostgreSQL and filesystem integration', () => {
  const previousDatabase = process.env.DATABASE_URL;
  const previousDirectory = process.env.PANEL_BRANDING_DIRECTORY;
  const previousQuota = process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES;
  let prisma: PrismaService;
  let observer: PrismaService;
  let root: string;
  let directory: string;
  let actorId: number | undefined;
  const ownedHistoryIds: string[] = [];

  const image = (color: string) =>
    sharp({ create: { width: 60, height: 40, channels: 4, background: color } })
      .png()
      .toBuffer();
  const iconPath = (hash: string) => join(directory, `icon-${hash}.png`);
  const age = async (path: string) => {
    const date = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(path, date, date);
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService();
    observer = new PrismaService();
    await Promise.all([prisma.$connect(), observer.$connect()]);
    const id = randomUUID();
    actorId = (
      await prisma.user.create({
        data: {
          username: `branding_storage_${id.replace(/-/g, '')}`,
          email: `${id}@tyravex.invalid`,
          password: 'integration-test-only',
        },
      })
    ).id;
  });

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), directoryPrefix));
    directory = join(root, 'assets');
    process.env.PANEL_BRANDING_DIRECTORY = directory;
    process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES = String(
      PANEL_BRANDING_STORAGE_MIN_BYTES,
    );
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    // Remove only the exact temporary directory created by this test, never a computed ancestor.
    const absolute = resolve(root);
    if (
      dirname(absolute) !== resolve(tmpdir()) ||
      !absolute.startsWith(join(resolve(tmpdir()), directoryPrefix))
    )
      throw new Error('Unexpected branding storage test directory');
    await rm(absolute, { recursive: true, force: true });
  });

  afterAll(async () => {
    try {
      if (prisma && actorId !== undefined) {
        await prisma.adminAuditLog.deleteMany({
          where: {
            actorId,
            targetType: 'PANEL_SETTING',
            targetId: 'branding-storage',
          },
        });
        await prisma.panelBrandingHistory.deleteMany({
          where: { id: { in: ownedHistoryIds } },
        });
        await prisma.user.delete({ where: { id: actorId } });
      }
    } finally {
      await Promise.all([prisma?.$disconnect(), observer?.$disconnect()]);
      if (previousDatabase === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabase;
      if (previousDirectory === undefined)
        delete process.env.PANEL_BRANDING_DIRECTORY;
      else process.env.PANEL_BRANDING_DIRECTORY = previousDirectory;
      if (previousQuota === undefined)
        delete process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES;
      else process.env.PANEL_BRANDING_STORAGE_LIMIT_BYTES = previousQuota;
    }
  });

  it('uses the PostgreSQL lock across store instances to admit one competing upload and permits deduplication at quota', async () => {
    const first = await image('#ff0000');
    const second = await image('#00ff00');
    const normalized = await Promise.all([
      normalizeBrandingImage(first, 'icon'),
      normalizeBrandingImage(second, 'icon'),
    ]);
    const allowance = Math.max(...normalized.map((value) => value.length));
    expect(allowance).toBeLessThan(normalized[0].length + normalized[1].length);
    await mkdir(directory);
    const filler = join(directory, 'operator-owned.bin');
    await writeFile(
      filler,
      Buffer.alloc(PANEL_BRANDING_STORAGE_MIN_BYTES - allowance),
    );
    const store = new BrandingAssetStore(prisma);
    const otherStore = new BrandingAssetStore(prisma);

    // A real transaction owns the lock first, so both independent stores must wait in PostgreSQL.
    let release!: () => void;
    let acquired!: () => void;
    const ready = new Promise<void>((done) => {
      acquired = done;
    });
    const hold = new Promise<void>((done) => {
      release = done;
    });
    const blocker = observer.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 6)::text`;
        acquired();
        await hold;
      },
      { timeout: 10_000 },
    );
    await ready;
    const pending = Promise.allSettled([
      store.upload('icon', first),
      otherStore.upload('icon', second),
    ]);
    try {
      const deadline = Date.now() + 5_000;
      let waiting = 0;
      while (Date.now() < deadline) {
        const rows = await observer.$queryRaw<
          { waiting: number }[]
        >`SELECT count(*)::int AS waiting FROM pg_locks WHERE locktype = 'advisory' AND classid = 847201 AND objid = 6 AND NOT granted`;
        waiting = rows[0].waiting;
        if (waiting >= 2) break;
        await new Promise((done) => setTimeout(done, 10));
      }
      expect(waiting).toBeGreaterThanOrEqual(2);
    } finally {
      release();
      await blocker;
      await pending;
    }
    const results = await pending;
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const rejected = results.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({
      message: 'BRANDING_STORAGE_QUOTA_EXCEEDED',
    });
    expect((rejected.reason as { getStatus(): number }).getStatus()).toBe(413);
    const winner = results.findIndex((result) => result.status === 'fulfilled');
    const { hash } = (
      results[winner] as PromiseFulfilledResult<{ hash: string }>
    ).value;
    const bytes = (await lstat(iconPath(hash))).size;
    expect(await readdir(directory)).toEqual(
      expect.arrayContaining(['operator-owned.bin', `icon-${hash}.png`]),
    );
    expect(await readdir(directory)).toHaveLength(2);

    await writeFile(
      filler,
      Buffer.alloc(PANEL_BRANDING_STORAGE_MIN_BYTES - bytes),
    );
    const before = await readFile(iconPath(hash));
    expect(
      await otherStore.upload('icon', winner === 0 ? first : second),
    ).toEqual({ hash });
    expect(await readFile(iconPath(hash))).toEqual(before);
    expect(
      (await lstat(filler)).size + (await lstat(iconPath(hash))).size,
    ).toBe(PANEL_BRANDING_STORAGE_MIN_BYTES);
  }, 20_000);

  it('commits cleanup intent before touching files, protects historical assets and audits the completed result', async () => {
    const beforeSettings = await prisma.panelBrandingSettings.findUnique({
      where: { id: 1 },
    });
    const store = new BrandingAssetStore(prisma);
    const storage = new BrandingStorageService(store);
    const protectedAsset = await store.upload('icon', await image('#123456'));
    const orphan = await store.upload('icon', await image('#654321'));
    await Promise.all([
      age(iconPath(protectedAsset.hash)),
      age(iconPath(orphan.hash)),
    ]);
    const orphanBytes = (await lstat(iconPath(orphan.hash))).size;
    const revision = await prisma.panelBrandingHistory.create({
      data: {
        actorId: actorId!,
        reason: 'UPDATE',
        panelName: `Storage integration ${randomUUID()}`,
        iconHash: protectedAsset.hash,
        footerLinks: [],
        brandingUpdatedAt: new Date(),
      },
    });
    ownedHistoryIds.push(revision.id);
    const unknown = join(directory, 'operator-owned.bin');
    await writeFile(unknown, 'must remain untouched');

    const originalCleanup = store.cleanupStorage.bind(store);
    let cleanupId: string | undefined;
    jest
      .spyOn(store, 'cleanupStorage')
      .mockImplementation(async (references) => {
        // This separate connection cannot observe an uncommitted intent from the cleanup transaction.
        const intent = await observer.adminAuditLog.findFirst({
          where: {
            actorId: actorId!,
            action: 'PANEL_BRANDING_STORAGE_CLEANUP_REQUESTED',
            targetId: 'branding-storage',
          },
          orderBy: { id: 'desc' },
        });
        expect(intent).not.toBeNull();
        expect(intent!.metadata).toMatchObject({
          plannedCount: 1,
          plannedBytes: orphanBytes,
        });
        cleanupId = (intent!.metadata as { cleanupId: string }).cleanupId;
        expect(cleanupId).toEqual(expect.any(String));
        expect(references.icon).toContain(protectedAsset.hash);
        await expect(lstat(iconPath(orphan.hash))).resolves.toBeDefined();
        return originalCleanup(references);
      });

    const result = await storage.cleanup(actorId!);
    expect(result).toMatchObject({
      deletedCount: 1,
      deletedBytes: orphanBytes,
      referencedCount: 1,
      reclaimableCount: 0,
    });
    await expect(lstat(iconPath(orphan.hash))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(
      store.assertExists('icon', protectedAsset.hash),
    ).resolves.toBeUndefined();
    expect(await readFile(unknown, 'utf8')).toBe('must remain untouched');
    const audit = await observer.adminAuditLog.findMany({
      where: { actorId: actorId!, targetId: 'branding-storage' },
      orderBy: { id: 'asc' },
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'PANEL_BRANDING_STORAGE_CLEANUP_REQUESTED',
      'PANEL_BRANDING_STORAGE_CLEANED',
    ]);
    expect(audit[1].metadata).toMatchObject({
      cleanupId,
      deletedCount: 1,
      deletedBytes: orphanBytes,
    });
    expect(
      await prisma.panelBrandingHistory.findUnique({
        where: { id: revision.id },
      }),
    ).toEqual(revision);
    expect(
      await prisma.panelBrandingSettings.findUnique({ where: { id: 1 } }),
    ).toEqual(beforeSettings);
  });
});
