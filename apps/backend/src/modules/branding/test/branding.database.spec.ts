import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { DEFAULT_PANEL_BRANDING } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { BrandingService } from '../branding.service';
import { BrandingAssetStore } from '../assets/branding-asset.store';
import { BrandingHistoryService } from '../history/branding-history.service';
import { brandingProtectedAssetReferences } from '../history/branding-history.references';

const databaseUrl = requireIntegrationDatabase();

describe('Panel branding PostgreSQL integration', () => {
  let prisma: PrismaService;
  let service: BrandingService;
  let store: BrandingAssetStore;
  let directory: string;
  let actorId: number | undefined;
  let ownsSettings = false;
  const previousDatabase = process.env.DATABASE_URL;
  const previousDirectory = process.env.PANEL_BRANDING_DIRECTORY;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    directory = await mkdtemp(join(tmpdir(), 'tyravex-branding-postgres-'));
    process.env.PANEL_BRANDING_DIRECTORY = directory;
    prisma = new PrismaService();
    await prisma.$connect();
    if (await prisma.panelBrandingSettings.findUnique({ where: { id: 1 } })) {
      throw new Error(
        'Refusing to alter pre-existing panel branding settings.',
      );
    }
    if (await prisma.panelBrandingHistory.count())
      throw new Error('Refusing to alter pre-existing branding history.');
    const id = randomUUID();
    const actor = await prisma.user.create({
      data: {
        username: `branding_${id.replace(/-/g, '')}`,
        email: `${id}@tyravex.invalid`,
        password: 'integration-test-only',
      },
    });
    actorId = actor.id;
    store = new BrandingAssetStore(prisma);
    service = new BrandingService(prisma, store);
  });

  afterAll(async () => {
    let cleanupError: Error | undefined;
    try {
      if (prisma) {
        if (ownsSettings) {
          await prisma.panelBrandingHistory.deleteMany();
          await prisma.panelBrandingSettings.deleteMany({ where: { id: 1 } });
        }
        if (actorId !== undefined) {
          await prisma.adminAuditLog.deleteMany({
            where: {
              actorId,
              targetType: 'PANEL_SETTING',
              targetId: 'branding',
            },
          });
          await prisma.user.delete({ where: { id: actorId } });
        }
        await prisma.$disconnect();
      }
    } catch (error) {
      cleanupError = error instanceof Error ? error : new Error(String(error));
    } finally {
      if (previousDatabase === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabase;
      if (previousDirectory === undefined)
        delete process.env.PANEL_BRANDING_DIRECTORY;
      else process.env.PANEL_BRANDING_DIRECTORY = previousDirectory;
    }
    if (directory) {
      if (
        !resolve(directory).startsWith(
          join(resolve(tmpdir()), 'tyravex-branding-postgres-'),
        )
      )
        throw new Error('Unexpected branding test directory');
      await rm(directory, { recursive: true, force: true });
    }
    if (cleanupError) throw cleanupError;
  });

  it('persists real images and audit history, rejects stale writes and restores defaults', async () => {
    expect(await service.publicSettings()).toEqual(DEFAULT_PANEL_BRANDING);
    const input = await sharp({
      create: { width: 64, height: 32, channels: 4, background: '#7791ff' },
    })
      .png()
      .toBuffer();
    const logo = await store.upload('logo', input);
    const icon = await store.upload('icon', input);
    const background = await store.upload('background', input);
    const settings = await service.update(
      {
        panelName: 'Integration Hosting',
        shortName: 'Integration',
        loginBackgroundHash: background.hash,
        loginBackgroundDim: 72,
        footerLinks: [{ kind: 'help', url: '/support' }],
        logoHash: logo.hash,
        iconHash: icon.hash,
        expectedUpdatedAt: null,
      },
      actorId!,
    );
    ownsSettings = true;
    expect(settings).toMatchObject({
      panelName: 'Integration Hosting',
      showPoweredBy: true,
    });
    const persisted = await prisma.panelBrandingSettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(persisted).toMatchObject({
      panelName: 'Integration Hosting',
      logoHash: logo.hash,
      iconHash: icon.hash,
      shortName: 'Integration',
      loginBackgroundHash: background.hash,
      loginBackgroundDim: 72,
      footerLinks: [{ kind: 'help', url: '/support' }],
    });
    expect(await new BrandingService(prisma, store).publicSettings()).toEqual(
      settings,
    );
    expect(
      await sharp(await store.image('icon', icon.hash, 32)).metadata(),
    ).toMatchObject({ format: 'png', width: 32, height: 32 });

    const writes = await Promise.allSettled([
      service.update(
        {
          panelName: 'First administrator',
          logoHash: logo.hash,
          iconHash: icon.hash,
          expectedUpdatedAt: settings.updatedAt,
        },
        actorId!,
      ),
      service.update(
        {
          panelName: 'Second administrator',
          logoHash: logo.hash,
          iconHash: icon.hash,
          expectedUpdatedAt: settings.updatedAt,
        },
        actorId!,
      ),
    ]);
    expect(
      writes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      writes.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const current = await service.adminSettings();
    const restored = await service.update(
      {
        panelName: 'Tyravex',
        shortName: null,
        loginBackgroundHash: null,
        loginBackgroundDim: 65,
        footerLinks: [],
        logoHash: null,
        iconHash: null,
        expectedUpdatedAt: current.updatedAt,
      },
      actorId!,
    );
    expect(restored).toMatchObject({
      ...DEFAULT_PANEL_BRANDING,
      shortName: null,
      footerLinks: [],
      updatedAt: restored.updatedAt,
    });
    expect(typeof restored.updatedAt).toBe('string');
    expect(
      await prisma.adminAuditLog.count({
        where: { actorId, action: 'PANEL_BRANDING_CHANGED' },
      }),
    ).toBe(3);
    await expect(
      prisma.$executeRaw`INSERT INTO "PanelBrandingSettings" ("id", "panelName", "updatedAt") VALUES (2, 'Invalid singleton', CURRENT_TIMESTAMP)`,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`UPDATE "PanelBrandingSettings" SET "logoHash" = '../invalid' WHERE "id" = 1`,
    ).rejects.toThrow();
    expect(
      (
        await prisma.panelBrandingSettings.findUniqueOrThrow({
          where: { id: 1 },
        })
      ).logoHash,
    ).toBeNull();
  });

  it('pages immutable snapshots, protects every historical asset and restores through CAS without rewriting history', async () => {
    const history = new BrandingHistoryService(prisma, service);
    const before = await history.list({ limit: '2' });
    expect(before.items).toHaveLength(2);
    expect(before.items[0].isCurrent).toBe(true);
    expect(before.nextCursor).toBe(before.items[1].id);
    const rest = await history.list({ limit: '2', cursor: before.nextCursor });
    expect(rest.items).toHaveLength(2);
    expect(rest.nextCursor).toBeNull();
    const initial = rest.items.find((entry) => entry.reason === 'INITIAL')!;
    expect(initial.branding).toEqual(DEFAULT_PANEL_BRANDING);
    const assetSnapshot = rest.items.find(
      (entry) => entry.reason === 'UPDATE',
    )!;
    const protectedAssets = await prisma.$transaction((tx) =>
      brandingProtectedAssetReferences(tx),
    );
    expect(protectedAssets.logo).toContain(assetSnapshot.branding.logoHash);
    expect(protectedAssets.icon).toContain(assetSnapshot.branding.iconHash);
    expect(protectedAssets.background).toContain(
      assetSnapshot.branding.loginBackgroundHash,
    );
    const restored = await history.restore(
      initial.id,
      { expectedUpdatedAt: before.currentUpdatedAt },
      actorId!,
    );
    expect(restored).toMatchObject({
      ...DEFAULT_PANEL_BRANDING,
      updatedAt: restored.updatedAt,
    });
    expect(typeof restored.updatedAt).toBe('string');
    const after = await history.list({});
    expect(after.items).toHaveLength(5);
    expect(after.items[0]).toMatchObject({
      reason: 'RESTORE',
      restoredFromId: initial.id,
      isCurrent: true,
    });
    expect(after.items.find((entry) => entry.id === initial.id)).toEqual({
      ...initial,
      isCurrent: false,
    });
    await expect(
      history.restore(
        initial.id,
        { expectedUpdatedAt: before.currentUpdatedAt },
        actorId!,
      ),
    ).rejects.toThrow('BRANDING_SETTINGS_CHANGED');
    expect(await prisma.panelBrandingHistory.count()).toBe(5);
    await expect(
      prisma.$executeRaw`UPDATE "PanelBrandingHistory" SET "iconHash" = '../bad' WHERE "id" = ${initial.id}`,
    ).rejects.toThrow();
  });
});
