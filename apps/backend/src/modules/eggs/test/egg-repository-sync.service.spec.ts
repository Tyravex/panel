import { testMatch } from '@/common/test/matchers';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

import { EggRepositorySyncService } from '../egg-repository-sync.service';
import { TYRAVEX_EGGS_INDEX } from '../catalog/egg-source';
import { PANEL_BUILD } from '@/modules/panel-updates/panel-build';

describe('Egg repository synchronization', () => {
  const manifest = {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: 'sample',
    name: 'Sample',
    version: '1.0.0',
    category: 'server',
    runtime: { image: 'alpine:3.21', startup: 'echo test' },
    resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
  };
  const repository = {
    id: 'repo-1',
    url: 'https://example.com/catalog/index.json',
    status: 'ENABLED',
  };
  const db = {
    eggRepository: { findUnique: jest.fn() },
    egg: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    panelSetting: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    adminAuditLog: { create: jest.fn() },
  };
  const prisma = {
    ...db,
    $transaction: (callback: (tx: typeof db) => unknown) => callback(db),
  };
  const remote = { getJson: jest.fn() };
  const sync = new EggRepositorySyncService(
    prisma as unknown as PrismaService,
    remote,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    db.egg.findMany.mockResolvedValue([]);
    db.eggRepository.findUnique.mockResolvedValue(repository);
    db.egg.findFirst.mockResolvedValue(null);
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url === repository.url
          ? {
              format: 'tyravex-egg-repository',
              schemaVersion: 1,
              eggs: ['eggs/sample.json'],
            }
          : manifest,
      ),
    );
  });
  it('loads relative manifests and previews without writing to storage', async () => {
    const result = await sync.preview('repo-1');
    expect(result.entries[0]).toMatchObject({
      path: 'eggs/sample.json',
      state: 'NEW',
      key: 'sample',
    });
    expect(remote.getJson).toHaveBeenCalledWith(
      'https://example.com/catalog/eggs/sample.json',
    );
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('enforces repository minimums again during import, including existing definitions', async () => {
    const previous = { ...PANEL_BUILD };
    Object.assign(PANEL_BUILD, {
      version: '1.0.0-rc.9',
      channel: 'prerelease',
    });
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url === repository.url
          ? {
              schemaVersion: 1,
              eggs: [
                {
                  id: manifest.id,
                  name: manifest.name,
                  version: manifest.version,
                  category: manifest.category,
                  path: 'eggs/sample.json',
                  minPanelVersion: '1.0.0-rc.10',
                },
              ],
            }
          : manifest,
      ),
    );
    db.egg.findFirst.mockResolvedValue({ manifest });
    try {
      const preview = await sync.preview('repo-1');
      expect(preview.entries[0]).toMatchObject({
        minPanelVersion: '1.0.0-rc.10',
        state: 'UNSUPPORTED',
        error: 'EGG_PANEL_VERSION_REQUIRED',
      });
      expect(preview.entries[0].manifest).toEqual(manifest);
      await expect(
        sync.sync(7, 'repo-1', ['eggs/sample.json'], preview.digest),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(db.egg.create).not.toHaveBeenCalled();
      expect(db.$queryRaw).not.toHaveBeenCalled();
    } finally {
      Object.assign(PANEL_BUILD, previous);
    }
  });
  it('rejects invalid requirement metadata instead of ignoring it', async () => {
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url === repository.url
          ? {
              schemaVersion: 1,
              eggs: [
                {
                  id: manifest.id,
                  name: manifest.name,
                  version: manifest.version,
                  category: manifest.category,
                  path: 'eggs/sample.json',
                  minPanelVersion: 'v1.0.0',
                },
              ],
            }
          : manifest,
      ),
    );
    expect((await sync.preview('repo-1')).entries[0].state).toBe('INVALID');
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    'preserves the previous enabled state %s when importing a newer version',
    async (isEnabled) => {
      db.egg.findMany.mockResolvedValue([{ version: '0.9.0', isEnabled }]);
      const preview = await sync.preview('repo-1');
      await sync.sync(
        7,
        'repo-1',
        ['eggs/sample.json'],
        preview.digest,
        false,
        !isEnabled,
      );
      expect(db.egg.create).toHaveBeenCalledWith(
        testMatch.objectContaining({
          data: testMatch.objectContaining({ isEnabled }),
        }),
      );
    },
  );
  it('enables a new Egg family when explicitly requested', async () => {
    const preview = await sync.preview('repo-1');
    await sync.sync(
      7,
      'repo-1',
      ['eggs/sample.json'],
      preview.digest,
      false,
      true,
    );
    expect(db.egg.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ isEnabled: true }),
      }),
    );
  });
  it('rejects cross-origin manifest paths', async () => {
    remote.getJson.mockResolvedValue({
      format: 'tyravex-egg-repository',
      schemaVersion: 1,
      eggs: ['https://evil.com/egg.json'],
    });
    await expect(sync.preview('repo-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(remote.getJson).toHaveBeenCalledTimes(1);
  });
  it('never fetches a disabled source', async () => {
    db.eggRepository.findUnique.mockResolvedValue({
      ...repository,
      status: 'DISABLED',
    });
    await expect(sync.preview('repo-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(remote.getJson).not.toHaveBeenCalled();
  });
  it('imports selected definitions as pending and disabled', async () => {
    expect(
      await sync.sync(
        42,
        'repo-1',
        ['eggs/sample.json'],
        (await sync.preview('repo-1')).digest,
      ),
    ).toEqual({ imported: 1, skipped: 0 });
    expect(db.egg.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          isEnabled: false,
          sourceType: 'COMMUNITY',
        }),
      }),
    );
    expect(db.adminAuditLog.create).toHaveBeenCalledTimes(1);
  });
  it('skips identical versions independent of JSON object property order', async () => {
    db.egg.findFirst.mockResolvedValue({
      manifest: Object.fromEntries(Object.entries(manifest).reverse()),
    });
    expect(
      await sync.sync(
        42,
        'repo-1',
        ['eggs/sample.json'],
        (await sync.preview('repo-1')).digest,
      ),
    ).toEqual({ imported: 0, skipped: 1 });
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('does not overwrite a conflicting existing version', async () => {
    db.egg.findFirst.mockResolvedValue({
      manifest: { ...manifest, name: 'Changed upstream' },
    });
    await expect(
      sync.sync(
        42,
        'repo-1',
        ['eggs/sample.json'],
        (await sync.preview('repo-1')).digest,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('rejects a changed manifest after preview before writing', async () => {
    const preview = await sync.preview('repo-1');
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url === repository.url
          ? {
              format: 'tyravex-egg-repository',
              schemaVersion: 1,
              eggs: ['eggs/sample.json'],
            }
          : { ...manifest, name: 'Changed' },
      ),
    );
    await expect(
      sync.sync(42, 'repo-1', ['eggs/sample.json'], preview.digest),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('shows invalid manifests individually without discarding the entire preview', async () => {
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url === repository.url
          ? {
              format: 'tyravex-egg-repository',
              schemaVersion: 1,
              eggs: ['eggs/sample.json'],
            }
          : { invalid: true },
      ),
    );
    const preview = await sync.preview('repo-1');
    expect(preview.entries[0]).toMatchObject({
      state: 'INVALID',
      manifest: null,
    });
    await expect(
      sync.sync(42, 'repo-1', ['eggs/sample.json'], preview.digest),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('rechecks the setting inside the import transaction for automatic runs', async () => {
    db.panelSetting.findUnique.mockResolvedValue({ booleanValue: false });
    const preview = await sync.preview('repo-1');
    await expect(
      sync.sync(null, 'repo-1', ['eggs/sample.json'], preview.digest, true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('never trusts an official flag on a noncanonical automatic source', async () => {
    db.panelSetting.findUnique.mockResolvedValue({ booleanValue: true });
    db.eggRepository.findUnique.mockResolvedValue({
      ...repository,
      isOfficial: true,
    });
    const preview = await sync.preview('repo-1');
    await expect(
      sync.sync(null, 'repo-1', ['eggs/sample.json'], preview.digest, true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.egg.create).not.toHaveBeenCalled();
  });
  it('records verified official provenance while retaining disabled status', async () => {
    db.panelSetting.findUnique.mockResolvedValue({ booleanValue: true });
    db.eggRepository.findUnique.mockResolvedValue({
      ...repository,
      isOfficial: true,
      url: TYRAVEX_EGGS_INDEX,
    });
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes('/commits/')
          ? { sha: 'a'.repeat(40) }
          : url.endsWith('/registry.json')
            ? { schemaVersion: 1, eggs: ['eggs/sample.json'] }
            : manifest,
      ),
    );
    const preview = await sync.preview('repo-1');
    await sync.sync(null, 'repo-1', ['eggs/sample.json'], preview.digest, true);
    expect(db.egg.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          sourceType: 'OFFICIAL',
          isEnabled: false,
        }),
      }),
    );
  });
  it('shows v2 entries from the same commit but refuses to import an unsupported installer', async () => {
    db.eggRepository.findUnique.mockResolvedValue({
      ...repository,
      isOfficial: true,
      url: TYRAVEX_EGGS_INDEX,
    });
    const entry = {
      id: 'tyravex.unsupported.example',
      name: 'Unsupported Example',
      version: '1.0.0',
      path: 'eggs-v2/games/unsupported-example/egg.json',
    };
    remote.getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes('/commits/')
          ? { sha: 'a'.repeat(40) }
          : url.endsWith('/registry.json')
            ? { schemaVersion: 1, eggs: ['eggs/sample.json'] }
            : url.endsWith('/registry.v2.json')
              ? { schemaVersion: 2, eggs: [entry] }
              : manifest,
      ),
    );
    const preview = await sync.preview('repo-1');
    expect(preview.entries).toEqual(
      testMatch.arrayContaining([
        testMatch.objectContaining({ key: entry.id, state: 'UNSUPPORTED' }),
      ]),
    );
    await expect(
      sync.sync(42, 'repo-1', [entry.path], preview.digest),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.egg.create).not.toHaveBeenCalled();
  });
});
