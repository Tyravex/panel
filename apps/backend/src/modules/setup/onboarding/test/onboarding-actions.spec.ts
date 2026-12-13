import type { PrismaService } from '@/prisma/prisma.service';
import type { SetupOnboardingOwnerGuard } from '../setup-onboarding-owner.guard';
import type { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import type { SetupOnboardingItemInput } from '@shared/types';
import { SetupOnboardingService } from '../setup-onboarding.service';
import { bundledPluginDigest } from '../onboarding-catalog.service';
import { nativePluginDefinition } from '@/modules/plugins/functional/native-plugin-registry';
import { defaultPreferences, ONBOARDING_LEASE_MS } from '../onboarding.input';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { eggDigest } from '@/modules/eggs/catalog/egg-source';

jest.mock('@/modules/plugins/functional/native-plugin-registry', () => {
  const definition = {
    manifest: {
      schemaVersion: 1,
      id: 'example.native',
      name: 'Example',
      version: '1.0.0',
      compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' },
      type: 'integration',
      runtime: 'native',
      translations: {
        namespace: 'plugin.example.native',
        defaultLanguage: 'en',
        languages: ['en'],
      },
      permissions: [],
      database: { schema: 'plugin_example', migrations: ['001_initial'] },
    },
    initialMigration: [],
    removeData: jest.fn(),
  };
  return {
    NATIVE_PLUGIN_DEFINITIONS: [definition],
    nativePluginDefinition: (id: string) =>
      id === definition.manifest.id ? definition : undefined,
  };
});

const request = (
  requestId = 'c48aa6a6-6048-4bd3-a86b-3fc8f6dd3d88',
): SetupOnboardingItemInput => ({
  kind: 'plugin',
  id: 'example.native',
  version: '1.0.0',
  sha256: bundledPluginDigest(
    nativePluginDefinition('example.native')!.manifest,
  ),
  requestId,
});

interface AuditCall {
  data: { metadata: { onboardingEvent: string } };
}
interface TestDatabase {
  panelInstallation: {
    findUnique: jest.Mock<Promise<{ onboarding: Record<string, unknown> }>, []>;
    update: jest.Mock<
      Promise<object>,
      [{ data: { onboarding: Record<string, unknown> } }]
    >;
  };
  plugin: { findUnique: jest.Mock<Promise<unknown>, unknown[]> };
  egg: { findFirst: jest.Mock<Promise<unknown>, unknown[]> };
  adminAuditLog: { create: jest.Mock<Promise<object>, [AuditCall]> };
  $queryRaw: jest.Mock<Promise<Array<{ id: number }>>, unknown[]>;
  $transaction: jest.Mock<
    Promise<unknown>,
    [(db: TestDatabase) => Promise<unknown>]
  >;
}

describe('Owner onboarding durable per-item actions', () => {
  let saved: Record<string, unknown>;
  let db: TestDatabase;
  let owners: { assertOwner: jest.Mock<Promise<void>, unknown[]> };
  let installer: { install: jest.Mock<Promise<unknown>, unknown[]> };
  let service: SetupOnboardingService;
  beforeEach(() => {
    saved = {
      revision: 1,
      preferences: defaultPreferences(),
      items: [],
      completed: false,
      otherInternalState: { preserved: true },
    };
    db = {
      panelInstallation: {
        findUnique: jest
          .fn<Promise<{ onboarding: Record<string, unknown> }>, []>()
          .mockImplementation(() =>
            Promise.resolve({ onboarding: structuredClone(saved) }),
          ),
        update: jest
          .fn<
            Promise<object>,
            [{ data: { onboarding: Record<string, unknown> } }]
          >()
          .mockImplementation(({ data }) => {
            saved = structuredClone(data.onboarding);
            return Promise.resolve({});
          }),
      },
      plugin: {
        findUnique: jest
          .fn<Promise<unknown>, unknown[]>()
          .mockResolvedValue(null),
      },
      egg: {
        findFirst: jest
          .fn<Promise<unknown>, unknown[]>()
          .mockResolvedValue(null),
      },
      adminAuditLog: {
        create: jest.fn<Promise<object>, [AuditCall]>().mockResolvedValue({}),
      },
      $queryRaw: jest
        .fn<Promise<Array<{ id: number }>>, unknown[]>()
        .mockResolvedValue([{ id: 1 }]),
      $transaction: jest.fn<
        Promise<unknown>,
        [(db: TestDatabase) => Promise<unknown>]
      >(),
    };
    let tail: Promise<unknown> = Promise.resolve();
    db.$transaction.mockImplementation((work) => {
      const current = tail.then(() => work(db));
      tail = current.catch(() => undefined);
      return current;
    });
    owners = {
      assertOwner: jest
        .fn<Promise<void>, unknown[]>()
        .mockResolvedValue(undefined),
    };
    installer = {
      install: jest.fn<Promise<unknown>, unknown[]>().mockResolvedValue({}),
    };
    service = new SetupOnboardingService(
      db as unknown as PrismaService,
      {} as never,
      owners as unknown as SetupOnboardingOwnerGuard,
      installer as unknown as FunctionalPluginInstallerService,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });
  afterEach(() => jest.restoreAllMocks());

  it('audits a native action through the existing installer and preserves independent JSON keys', async () => {
    expect(await service.item(7, request())).toMatchObject({
      status: 'SUCCEEDED',
      version: '1.0.0',
    });
    expect(installer.install).toHaveBeenCalledWith(
      'example.native',
      7,
      'example.native',
    );
    expect(owners.assertOwner).toHaveBeenCalledTimes(2);
    expect(saved).toHaveProperty('otherInternalState.preserved', true);
    expect(
      db.adminAuditLog.create.mock.calls.map(
        ([call]: [{ data: { metadata: { onboardingEvent: string } } }]) =>
          call.data.metadata.onboardingEvent,
      ),
    ).toEqual(['ITEM_STARTED', 'ITEM_FINISHED']);
  });
  it('returns the saved result for the same request and rejects reusing its ID with a different pin', async () => {
    const outcome = await service.item(7, request());
    expect(await service.item(7, request())).toEqual(outcome);
    await expect(
      service.item(7, { ...request(), sha256: '1'.repeat(64) }),
    ).rejects.toThrow('SETUP_ONBOARDING_REQUEST_REUSED');
    expect(installer.install).toHaveBeenCalledTimes(1);
  });
  it('does not execute a second item attempt while another process has its live claim', async () => {
    let finish!: () => void;
    installer.install.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const running = service.item(7, request());
    while (!finish) await new Promise<void>((resolve) => setImmediate(resolve));
    const anotherProcess = new SetupOnboardingService(
      db as unknown as PrismaService,
      {} as never,
      owners as unknown as SetupOnboardingOwnerGuard,
      installer as unknown as FunctionalPluginInstallerService,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    expect(await anotherProcess.item(7, request())).toMatchObject({
      status: 'RUNNING',
    });
    expect((await anotherProcess.status()).items[0].status).toBe('RUNNING');
    await expect(
      anotherProcess.item(7, request('f59bd35e-cf5f-46a9-9e7d-b81b082a1992')),
    ).rejects.toThrow('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
    finish();
    await running;
    expect(installer.install).toHaveBeenCalledTimes(1);
  });
  it('persists an uncertain installer failure without disclosing its details or authorizing replay', async () => {
    installer.install.mockRejectedValue(
      new Error('private database connection details'),
    );
    const result = await service.item(7, request());
    expect(result).toMatchObject({
      status: 'UNKNOWN',
      errorCode: 'SETUP_ONBOARDING_RESULT_UNKNOWN',
    });
    expect(JSON.stringify(saved)).not.toContain('private database');
    expect(await service.item(7, request())).toEqual(result);
    await expect(
      service.item(7, request('f59bd35e-cf5f-46a9-9e7d-b81b082a1992')),
    ).rejects.toThrow('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
    expect(installer.install).toHaveBeenCalledTimes(1);
  });
  it('records a changed catalog pin as a safe failure before mutation and permits an explicit new corrected request', async () => {
    expect(
      await service.item(7, { ...request(), sha256: '1'.repeat(64) }),
    ).toMatchObject({
      status: 'FAILED',
      errorCode: 'SETUP_ONBOARDING_CATALOG_CHANGED',
    });
    expect(installer.install).not.toHaveBeenCalled();
    expect(
      await service.item(7, request('f59bd35e-cf5f-46a9-9e7d-b81b082a1992')),
    ).toMatchObject({ status: 'SUCCEEDED' });
  });
  it('projects expired claims as unknown without a GET write and blocks a new attempt', async () => {
    const at = Date.now() - ONBOARDING_LEASE_MS - 1000;
    saved.items = [
      {
        ...request(),
        status: 'RUNNING',
        startedAt: new Date(at).toISOString(),
        leaseExpiresAt: new Date(at + ONBOARDING_LEASE_MS).toISOString(),
      },
    ];
    expect((await service.status()).items[0]).toMatchObject({
      status: 'UNKNOWN',
    });
    expect(db.panelInstallation.update).not.toHaveBeenCalled();
    await expect(
      service.item(7, request('f59bd35e-cf5f-46a9-9e7d-b81b082a1992')),
    ).rejects.toThrow('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
    expect(installer.install).not.toHaveBeenCalled();
  });
  it('keeps preferences and completion separate from installation side effects', async () => {
    await service.preferences(7, {
      plugins: ['example.native'],
      eggs: [],
      smtp: true,
      mfa: true,
      officialAddons: true,
    });
    const complete = await service.complete(7, {});
    expect(complete.completed).toBe(true);
    expect(installer.install).not.toHaveBeenCalled();
    await expect(service.item(7, request())).rejects.toThrow(
      'SETUP_ONBOARDING_COMPLETED',
    );
  });
  it('rechecks Owner membership after preparation and leaves a safe failed receipt when revoked', async () => {
    owners.assertOwner
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('revoked'));
    expect(await service.item(7, request())).toMatchObject({
      status: 'FAILED',
    });
    expect(installer.install).not.toHaveBeenCalled();
  });
  it('rejects injected URLs or trust flags before any claim or installer call', async () => {
    await expect(
      service.item(7, { ...request(), url: 'https://attacker.invalid' }),
    ).rejects.toThrow('SETUP_ONBOARDING_INVALID_ITEM');
    await expect(
      service.item(7, { ...request(), isOfficial: true }),
    ).rejects.toThrow('SETUP_ONBOARDING_INVALID_ITEM');
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(installer.install).not.toHaveBeenCalled();
  });
  it('pins real language ZIP bytes and delegates installation only after the existing ZIP validator accepts its identity', async () => {
    const zip = new JSZip();
    zip.file(
      'manifest.json',
      JSON.stringify({
        schemaVersion: 1,
        id: 'example.french',
        type: 'language',
        version: '1.0.0',
        language: { code: 'fr', name: 'French', nativeName: 'French' },
        translations: {
          namespace: 'translation',
          path: './translations/fr.json',
        },
      }),
    );
    zip.file('translations/fr.json', JSON.stringify({ welcome: 'Bonjour' }));
    const archive = await zip.generateAsync({ type: 'nodebuffer' });
    // The host ZIP contract deliberately requires explicit UTF-8 flags even for ASCII paths.
    let cursor = archive.readUInt32LE(archive.length - 22 + 16);
    const count = archive.readUInt16LE(archive.length - 22 + 10);
    for (let index = 0; index < count; index++) {
      archive.writeUInt16LE(0x0800, cursor + 8);
      archive.writeUInt16LE(0x0800, archive.readUInt32LE(cursor + 42) + 6);
      cursor +=
        46 +
        archive.readUInt16LE(cursor + 28) +
        archive.readUInt16LE(cursor + 30) +
        archive.readUInt16LE(cursor + 32);
    }
    const pinned = {
      ...request(),
      id: 'example.french',
      sha256: createHash('sha256').update(archive).digest('hex'),
    };
    const catalog = {
      languageCandidate: jest.fn().mockResolvedValue({
        type: 'language',
        downloadUrl:
          'https://github.com/Tyravex/tyravex-plugins/releases/download/fr-v1.0.0/fr.zip',
      }),
    };
    const downloads = { download: jest.fn().mockResolvedValue(archive) };
    const packages = {
      installLanguagePackage: jest.fn().mockResolvedValue({}),
    };
    service = new SetupOnboardingService(
      db as unknown as PrismaService,
      catalog as never,
      owners as unknown as SetupOnboardingOwnerGuard,
      installer as unknown as FunctionalPluginInstallerService,
      packages as never,
      {} as never,
      downloads as never,
      {} as never,
      {} as never,
    );
    expect(await service.item(7, pinned)).toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(packages.installLanguagePackage).toHaveBeenCalledWith(archive);
    expect(catalog.languageCandidate).toHaveBeenCalledWith(pinned);
    expect(downloads.download).toHaveBeenCalledWith(
      'https://github.com/Tyravex/tyravex-plugins/releases/download/fr-v1.0.0/fr.zip',
    );
  });
  it('rejects changed language bytes before invoking any installer', async () => {
    const catalog = {
      languageCandidate: jest.fn().mockResolvedValue({
        type: 'language',
        downloadUrl:
          'https://github.com/Tyravex/tyravex-plugins/releases/download/fr-v1.0.0/fr.zip',
      }),
    };
    const packages = { installLanguagePackage: jest.fn() };
    service = new SetupOnboardingService(
      db as unknown as PrismaService,
      catalog as never,
      owners as unknown as SetupOnboardingOwnerGuard,
      installer as unknown as FunctionalPluginInstallerService,
      packages as never,
      {} as never,
      {
        download: jest.fn().mockResolvedValue(Buffer.from('modified')),
      } as never,
      {} as never,
      {} as never,
    );
    expect(
      await service.item(7, { ...request(), id: 'example.french' }),
    ).toMatchObject({
      status: 'FAILED',
      errorCode: 'SETUP_ONBOARDING_PACKAGE_CHANGED',
    });
    expect(packages.installLanguagePackage).not.toHaveBeenCalled();
  });
  it('uses the pinned official Egg sync pipeline and explicitly enables the matching imported definition', async () => {
    const manifest = {
      key: 'example.egg',
      version: '1.0.0',
      name: 'Example Egg',
    };
    const catalog = {
      officialRepository: jest
        .fn()
        .mockResolvedValue({ id: 'official-repository' }),
    };
    const sync = {
      preview: jest.fn().mockResolvedValue({
        digest: 'c'.repeat(64),
        entries: [
          {
            key: 'example.egg',
            version: '1.0.0',
            path: 'eggs/example.json',
            state: 'NEW',
            manifest,
            sha256: eggDigest(manifest),
          },
        ],
      }),
      sync: jest.fn().mockResolvedValue({ imported: 1 }),
    };
    const eggs = { setEggStatus: jest.fn().mockResolvedValue({}) };
    db.egg = {
      findFirst: jest
        .fn<Promise<unknown>, unknown[]>()
        .mockResolvedValue({ id: 'imported-egg', isEnabled: false, manifest }),
    };
    service = new SetupOnboardingService(
      db as unknown as PrismaService,
      catalog as never,
      owners as unknown as SetupOnboardingOwnerGuard,
      installer as unknown as FunctionalPluginInstallerService,
      {} as never,
      {} as never,
      {} as never,
      sync as never,
      eggs as never,
    );
    expect(
      await service.item(7, {
        ...request(),
        kind: 'egg',
        id: 'example.egg',
        sha256: eggDigest(manifest),
      }),
    ).toMatchObject({ status: 'SUCCEEDED' });
    expect(sync.sync).toHaveBeenCalledWith(
      7,
      'official-repository',
      ['eggs/example.json'],
      'c'.repeat(64),
      false,
      false,
    );
    expect(eggs.setEggStatus).toHaveBeenCalledWith(7, 'imported-egg', true);
  });
  it('retains unresolved outcomes when the Owner explicitly finishes the optional checklist', async () => {
    saved.items = [
      {
        ...request(),
        status: 'UNKNOWN',
        startedAt: new Date().toISOString(),
        leaseExpiresAt: new Date(
          Date.now() + ONBOARDING_LEASE_MS,
        ).toISOString(),
      },
    ];
    expect(await service.complete(7, {})).toMatchObject({
      completed: true,
      items: [{ status: 'UNKNOWN' }],
    });
    expect(installer.install).not.toHaveBeenCalled();
  });
});
