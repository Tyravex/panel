import { createHash } from 'node:crypto';
import { PluginCatalogUpdateService } from '../plugin-catalog-update.service';

const archive = Buffer.from('verified package fixture');
const sha256 = createHash('sha256').update(archive).digest('hex');
const id = 'tyravex.language.german';
const source = {
  id: 'official',
  name: 'Tyravex',
  url: 'https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json',
  isOfficial: true,
  status: 'ENABLED',
};
const entry = {
  id,
  type: 'language',
  version: '1.1.0',
  downloadUrl:
    'https://github.com/Tyravex/tyravex-plugins/releases/download/v1.1.0/de.zip',
  sha256,
};

describe('Plugin catalog updates', () => {
  let service: PluginCatalogUpdateService;
  let db: ReturnType<typeof createDbFixture>;
  function createDbFixture() {
    return {
      plugin: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id, version: '1.0.0', type: 'LANGUAGE' }]),
        findUnique: jest.fn().mockResolvedValue({
          id,
          version: '1.0.0',
          type: 'LANGUAGE',
          status: 'DISABLED',
        }),
      },
    };
  }
  let repositories: ReturnType<typeof createRepositoriesFixture>;
  function createRepositoriesFixture() {
    return {
      list: jest.fn().mockResolvedValue({ repositories: [source] }),
      getById: jest.fn().mockResolvedValue({ ...source }),
    };
  }
  let official: ReturnType<typeof createOfficialFixture>;
  function createOfficialFixture() {
    return {
      getOfficialRegistry: jest
        .fn()
        .mockResolvedValue({ plugins: [{ ...entry }] }),
    };
  }
  let community: ReturnType<typeof createCommunityFixture>;
  function createCommunityFixture() {
    return {
      getRegistry: jest.fn().mockRejectedValue(new Error('unreachable')),
    };
  }
  let packages: ReturnType<typeof createPackagesFixture>;
  function createPackagesFixture() {
    return { download: jest.fn().mockResolvedValue(archive) };
  }
  let updater: ReturnType<typeof createUpdaterFixture>;
  function createUpdaterFixture() {
    return {
      preview: jest.fn().mockResolvedValue({
        id,
        installedVersion: '1.0.0',
        availableVersion: '1.1.0',
        sha256,
        expectedUpdatedAt: '2026-11-21T10:00:00.000Z',
      }),
      update: jest.fn().mockResolvedValue({ id, version: '1.1.0' }),
    };
  }
  beforeEach(() => {
    db = createDbFixture();
    repositories = createRepositoriesFixture();
    official = createOfficialFixture();
    community = createCommunityFixture();
    packages = createPackagesFixture();
    updater = createUpdaterFixture();
    service = new PluginCatalogUpdateService(
      db as unknown as ConstructorParameters<
        typeof PluginCatalogUpdateService
      >[0],
      repositories as unknown as ConstructorParameters<
        typeof PluginCatalogUpdateService
      >[1],
      official as unknown as ConstructorParameters<
        typeof PluginCatalogUpdateService
      >[2],
      community,
      packages as unknown as ConstructorParameters<
        typeof PluginCatalogUpdateService
      >[4],
      updater as unknown as ConstructorParameters<
        typeof PluginCatalogUpdateService
      >[5],
    );
  });
  it('finds compatible newer versions without downloading or installing a package', async () => {
    expect((await service.check()).updates).toEqual([
      expect.objectContaining({
        pluginId: id,
        availableVersion: '1.1.0',
        repositoryId: 'official',
        isOfficial: true,
      }),
    ]);
    expect(official.getOfficialRegistry).toHaveBeenCalledWith(true);
    expect(packages.download).not.toHaveBeenCalled();
    expect(updater.update).not.toHaveBeenCalled();
  });
  it('reports partial failures and ignores disabled sources', async () => {
    repositories.list.mockResolvedValue({
      repositories: [
        source,
        { ...source, id: 'community', isOfficial: false },
        { ...source, id: 'disabled', status: 'DISABLED' },
      ],
    });
    const result = await service.check();
    expect(result.updates).toHaveLength(1);
    expect(result.errors).toEqual([
      { repositoryId: 'community', repositoryName: 'Tyravex' },
    ]);
    expect(community.getRegistry).toHaveBeenCalledTimes(1);
  });
  it('does not advertise a package requiring a different plugin API', async () => {
    official.getOfficialRegistry.mockResolvedValue({
      plugins: [
        {
          ...entry,
          compatibility: {
            pluginApiVersion: 999,
            minimumPanelVersion: '0.0.0',
          },
        },
      ],
    });
    expect((await service.check()).updates).toEqual([]);
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects incompatible catalog requirements before preview or update downloads', async () => {
    official.getOfficialRegistry.mockResolvedValue({
      plugins: [
        {
          ...entry,
          compatibility: {
            pluginApiVersion: 999,
            minimumPanelVersion: '0.0.0',
          },
        },
      ],
    });
    await expect(service.preview(id, 'official')).rejects.toThrow(
      'PLUGIN_COMPATIBILITY_API_MISMATCH',
    );
    await expect(
      service.update(42, id, {
        repositoryId: 'official',
        availableVersion: entry.version,
        sha256,
        expectedUpdatedAt: 'revision',
      }),
    ).rejects.toThrow('PLUGIN_COMPATIBILITY_API_MISMATCH');
    expect(packages.download).not.toHaveBeenCalled();
    expect(updater.preview).not.toHaveBeenCalled();
    expect(updater.update).not.toHaveBeenCalled();
  });
  it.each([
    { type: 'theme', version: '1.1.0' },
    { type: 'language', version: '1.0.0' },
    { type: 'language', version: '0.9.0' },
  ])('does not offer mismatched or older entries %j', async (candidate) => {
    official.getOfficialRegistry.mockResolvedValue({
      plugins: [{ ...entry, ...candidate }],
    });
    expect((await service.check()).updates).toEqual([]);
  });
  it('verifies the catalog checksum before previewing the ZIP', async () => {
    packages.download.mockResolvedValue(Buffer.from('tampered'));
    await expect(service.preview(id, 'official')).rejects.toThrow(
      'PLUGIN_CATALOG_CHECKSUM_MISMATCH',
    );
    expect(updater.preview).not.toHaveBeenCalled();
  });
  it('rejects a ZIP version different from its catalog declaration', async () => {
    updater.preview.mockResolvedValue({ availableVersion: '1.2.0' });
    await expect(service.preview(id, 'official')).rejects.toThrow(
      'PLUGIN_CATALOG_PACKAGE_MISMATCH',
    );
  });
  it('includes the exact server-resolved source in its preview', async () => {
    expect(await service.preview(id, 'official')).toMatchObject({
      repositoryUrl: source.url,
      downloadUrl: entry.downloadUrl,
      sha256,
    });
  });
  it('rejects a repository disabled after the update check', async () => {
    repositories.getById.mockResolvedValue({ ...source, status: 'DISABLED' });
    await expect(service.preview(id, 'official')).rejects.toThrow(
      'PLUGIN_REPOSITORY_DISABLED',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects changed catalog metadata before downloading on confirmation', async () => {
    await expect(
      service.update(42, id, {
        repositoryId: 'official',
        availableVersion: '1.2.0',
        sha256,
        expectedUpdatedAt: 'revision',
      }),
    ).rejects.toThrow('PLUGIN_CATALOG_CHANGED');
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rechecks the downloaded bytes and passes revision and provenance to the existing updater', async () => {
    await service.update(42, id, {
      repositoryId: 'official',
      availableVersion: '1.1.0',
      sha256,
      expectedUpdatedAt: 'revision',
    });
    expect(updater.update).toHaveBeenCalledWith(
      42,
      id,
      archive,
      'revision',
      sha256,
      { repositoryId: 'official', url: source.url },
    );
  });
});
