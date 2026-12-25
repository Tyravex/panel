import { testMatch } from '@/common/test/matchers';
import { asyncFixture } from '@/common/test/async-fixture';
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { PluginUpdaterService } from '../plugin-updater.service';
import { newerPluginVersion } from '../plugin-update-version';
import { stagePluginPackage } from '../../package/plugin-package-staging';
import { inspectPluginZip } from '../../package/plugin-zip-reader';
import type { PrismaService } from '@/prisma/prisma.service';

jest.mock('../../package/plugin-package-staging', () => ({
  stagePluginPackage: jest.fn(),
  discardStagedPluginPackage: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../package/plugin-zip-reader', () => ({
  inspectPluginZip: jest.fn(),
}));
const archive = Buffer.from('validated test ZIP');
const sha256 = createHash('sha256').update(archive).digest('hex');
const revision = new Date('2026-11-20T10:00:00Z');
const manifest = {
  id: 'example.language',
  type: 'language',
  version: '1.1.0',
  language: { code: 'fr', name: 'French updated' },
};

describe('Plugin update publication and rollback', () => {
  let root: string;
  let previousRoot: string | undefined;
  let service: PluginUpdaterService;
  let db: ReturnType<typeof createDbFixture>;
  function createDbFixture() {
    return {
      $transaction: jest.fn(),
      pluginRepository: { findUnique: jest.fn() },
      plugin: {
        findUnique: jest.fn(asyncFixture(() => ({ ...installed }))),
        update: jest.fn(
          asyncFixture(
            ({
              data,
            }: {
              data: Record<string, unknown> & {
                storagePath: string;
                sourceRepository?: string | null;
              };
            }) => ({ ...installed, ...data }),
          ),
        ),
      },
      language: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { code: 'fr', isBuiltIn: false, isEnabled: false },
          ]),
        update: jest.fn(),
      },
      panelTheme: { findMany: jest.fn(), update: jest.fn() },
      adminAuditLog: {
        create: jest.fn<
          Promise<unknown>,
          [{ data: { metadata: { sourceRepository?: string } } }]
        >(),
      },
      $queryRaw: jest.fn(),
    };
  }
  let installed: ReturnType<typeof createInstalledFixture>;
  function createInstalledFixture() {
    return {
      id: manifest.id,
      type: 'LANGUAGE',
      version: '1.0.0',
      status: 'DISABLED',
      storagePath: 'old/package',
      updatedAt: revision,
    };
  }
  beforeEach(async () => {
    jest.clearAllMocks();
    previousRoot = process.env.TYRAVEX_PLUGIN_STORAGE_DIR;
    root = await mkdtemp(join(tmpdir(), 'tyravex-update-'));
    process.env.TYRAVEX_PLUGIN_STORAGE_DIR = root;
    await mkdir(join(root, 'old', 'package'), { recursive: true });
    await writeFile(join(root, 'old', 'package', 'original'), 'original');
    installed = createInstalledFixture();
    db = createDbFixture();
    db.$transaction = jest.fn(
      asyncFixture((fn: (transaction: typeof db) => unknown) => fn(db)),
    );
    jest.mocked(stagePluginPackage).mockImplementation(async () => {
      const stagingPath = await mkdtemp(join(root, 'stage-'));
      await writeFile(join(stagingPath, 'updated'), 'new');
      return { stagingPath, inspection: { manifest } } as unknown as Awaited<
        ReturnType<typeof stagePluginPackage>
      >;
    });
    jest
      .mocked(inspectPluginZip)
      .mockResolvedValue({ manifest } as unknown as Awaited<
        ReturnType<typeof inspectPluginZip>
      >);
    service = new PluginUpdaterService(db as unknown as PrismaService);
  });
  afterEach(async () => {
    if (previousRoot === undefined)
      delete process.env.TYRAVEX_PLUGIN_STORAGE_DIR;
    else process.env.TYRAVEX_PLUGIN_STORAGE_DIR = previousRoot;
    await rm(root, { recursive: true, force: true });
  });
  it('previews the exact package checksum and current revision', async () => {
    expect(await service.preview(manifest.id, archive)).toMatchObject({
      installedVersion: '1.0.0',
      availableVersion: '1.1.0',
      expectedUpdatedAt: revision.toISOString(),
      sha256,
    });
  });
  it('publishes new files while retaining the previous package and disabled status', async () => {
    const result = await service.update(
      42,
      manifest.id,
      archive,
      revision.toISOString(),
      sha256,
    );
    expect(result.status).toBe('DISABLED');
    const update = db.plugin.update.mock.calls[0][0].data;
    expect(
      await readFile(join(root, update.storagePath, 'updated'), 'utf8'),
    ).toBe('new');
    expect(await readFile(join(root, 'old/package/original'), 'utf8')).toBe(
      'original',
    );
    expect(update.sourceRepository).toBeNull();
    expect(db.language.update).toHaveBeenCalledWith({
      where: { code: 'fr' },
      data: { name: 'French updated' },
    });
    expect(db.adminAuditLog.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          actorId: 42,
          action: 'PLUGIN_UPDATED',
        }),
      }),
    );
  });
  it('preserves old files and removes the new unpublished package when the transaction fails', async () => {
    db.adminAuditLog.create.mockRejectedValue(new Error('database failed'));
    await expect(
      service.update(42, manifest.id, archive, revision.toISOString(), sha256),
    ).rejects.toThrow('database failed');
    expect(await readdir(root)).toEqual(['old']);
    expect(await readFile(join(root, 'old/package/original'), 'utf8')).toBe(
      'original',
    );
  });
  it('retains server-verified catalog provenance in the plugin record', async () => {
    const source = {
      repositoryId: 'official',
      url: 'https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json',
    };
    await service.update(
      42,
      manifest.id,
      archive,
      revision.toISOString(),
      sha256,
      source,
    );
    expect(db.plugin.update.mock.calls[0][0].data.sourceRepository).toBe(
      source.url,
    );
    expect(
      db.adminAuditLog.create.mock.calls[0][0].data.metadata.sourceRepository,
    ).toBe(source.url);
  });
  it('rechecks a community repository inside the publication transaction', async () => {
    db.pluginRepository = {
      findUnique: jest.fn().mockResolvedValue({
        status: 'DISABLED',
        url: 'https://plugins.example.org/registry.json',
      }),
    };
    await expect(
      service.update(42, manifest.id, archive, revision.toISOString(), sha256, {
        repositoryId: 'community',
        url: 'https://plugins.example.org/registry.json',
      }),
    ).rejects.toThrow('PLUGIN_REPOSITORY_DISABLED');
    expect(db.plugin.update).not.toHaveBeenCalled();
    expect(await readFile(join(root, 'old/package/original'), 'utf8')).toBe(
      'original',
    );
    expect(await readdir(root)).toEqual(['old']);
  });
  it('preserves published files after a lost commit acknowledgement', async () => {
    db.$transaction.mockImplementation(
      async (fn: (transaction: typeof db) => Promise<unknown>) => {
        await fn(db);
        installed.storagePath =
          db.plugin.update.mock.calls[0][0].data.storagePath;
        throw new Error('lost acknowledgement');
      },
    );
    await expect(
      service.update(42, manifest.id, archive, revision.toISOString(), sha256),
    ).rejects.toThrow('lost acknowledgement');
    expect(
      await readFile(join(root, installed.storagePath, 'updated'), 'utf8'),
    ).toBe('new');
  });
  it('rejects stale revisions before changing the registration', async () => {
    await expect(
      service.update(
        42,
        manifest.id,
        archive,
        new Date(0).toISOString(),
        sha256,
      ),
    ).rejects.toThrow('changed after preview');
    expect(db.plugin.update).not.toHaveBeenCalled();
  });
  it('rejects a package changed after preview before staging', async () => {
    await expect(
      service.update(
        42,
        manifest.id,
        archive,
        revision.toISOString(),
        'a'.repeat(64),
      ),
    ).rejects.toThrow('Preview this ZIP');
    expect(stagePluginPackage).not.toHaveBeenCalled();
  });
  it.each(['INSTALLING', 'UNINSTALLING', 'UPDATING', 'FAILED'])(
    'rejects %s plugins',
    async (status) => {
      installed.status = status;
      await expect(service.preview(manifest.id, archive)).rejects.toThrow(
        'active or requires recovery',
      );
    },
  );
  it('rejects changing the registered language code', async () => {
    db.language.findMany.mockResolvedValue([{ code: 'de', isBuiltIn: false }]);
    await expect(
      service.update(42, manifest.id, archive, revision.toISOString(), sha256),
    ).rejects.toThrow('language code');
    expect(db.plugin.update).not.toHaveBeenCalled();
  });
  it('rejects a mismatched plugin package', async () => {
    jest.mocked(inspectPluginZip).mockResolvedValue({
      manifest: { ...manifest, id: 'other.plugin' },
    } as unknown as Awaited<ReturnType<typeof inspectPluginZip>>);
    await expect(service.preview(manifest.id, archive)).rejects.toThrow(
      'match the plugin ID',
    );
  });
  it('updates theme content without changing enabled flags, selection or IDs', async () => {
    installed.type = 'THEME';
    const themeManifest = {
      id: manifest.id,
      type: 'theme',
      version: '1.1.0',
      themes: [
        {
          key: 'aurora',
          name: 'Aurora updated',
          description: 'Updated tokens',
          tokens: { primary: '#112233' },
        },
      ],
    };
    const stagingPath = await mkdtemp(join(root, 'stage-'));
    jest.mocked(stagePluginPackage).mockResolvedValueOnce({
      stagingPath,
      inspection: { manifest: themeManifest },
    } as unknown as Awaited<ReturnType<typeof stagePluginPackage>>);
    db.panelTheme.findMany.mockResolvedValue([
      {
        id: 'retained-theme-id',
        key: `plugin.${manifest.id}.aurora`,
        isEnabled: false,
        userSelectable: false,
      },
    ]);
    await service.update(
      42,
      manifest.id,
      archive,
      revision.toISOString(),
      sha256,
    );
    expect(db.panelTheme.update).toHaveBeenCalledWith({
      where: { key: `plugin.${manifest.id}.aurora` },
      data: {
        name: 'Aurora updated',
        description: 'Updated tokens',
        tokens: { primary: '#112233' },
      },
    });
    expect(db.language.update).not.toHaveBeenCalled();
  });
  it('rejects a theme package that would remove registered keys', async () => {
    installed.type = 'THEME';
    const stagingPath = await mkdtemp(join(root, 'stage-'));
    jest.mocked(stagePluginPackage).mockResolvedValueOnce({
      stagingPath,
      inspection: {
        manifest: {
          id: manifest.id,
          type: 'theme',
          version: '1.1.0',
          themes: [],
        },
      },
    } as unknown as Awaited<ReturnType<typeof stagePluginPackage>>);
    db.panelTheme.findMany.mockResolvedValue([
      { key: `plugin.${manifest.id}.aurora` },
    ]);
    await expect(
      service.update(42, manifest.id, archive, revision.toISOString(), sha256),
    ).rejects.toThrow('preserve registered theme keys');
    expect(db.plugin.update).not.toHaveBeenCalled();
  });
});

describe('Plugin version precedence', () => {
  it.each([
    ['1.1.0', '1.0.0', true],
    ['1.0.0', '1.0.0', false],
    ['1.0.0', '1.1.0', false],
    ['1.0.0', '1.0.0-rc.1', true],
    ['1.0.0-rc.10', '1.0.0-rc.2', true],
    ['1.0.0-alpha', '1.0.0', false],
  ])('%s compared with %s', (next, current, result) => {
    expect(newerPluginVersion(next, current)).toBe(result);
  });
});
