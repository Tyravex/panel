import { createHash } from 'node:crypto';
import { createTestZip } from '@/test/helpers/create-test-zip';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginCatalogInstallService } from '../plugin-catalog-install.service';
import { PluginInstallerService } from '../../../installation/plugin-installer.service';
import { MarketplaceRegistryService } from '../../marketplace-registry.service';
import { MarketplaceRepositoriesService } from '../../marketplace-repositories.service';
import { PluginPackageDownloadService } from '../../../updates/catalog/plugin-package-download.service';

const id = 'example.language.german';
const manifest = {
  schemaVersion: 1,
  id,
  type: 'language',
  version: '1.2.14',
  compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' },
  language: { code: 'de', name: 'German', nativeName: 'Deutsch' },
  translations: { namespace: 'translation', path: './locales/de.json' },
};
function zip(value = manifest) {
  return createTestZip({
    'manifest.json': JSON.stringify(value),
    'locales/de.json': JSON.stringify({ common: { save: 'Speichern' } }),
  });
}
describe('Official catalog package installation', () => {
  const prisma = { plugin: { findUnique: jest.fn() } };
  const registry = { getOfficialRegistry: jest.fn() };
  const sources = { getById: jest.fn() };
  const packages = { download: jest.fn() };
  const installer = { installLanguagePackage: jest.fn() };
  const service = new PluginCatalogInstallService(
    prisma as unknown as PrismaService,
    registry as unknown as MarketplaceRegistryService,
    sources as unknown as MarketplaceRepositoriesService,
    packages as unknown as PluginPackageDownloadService,
    installer as unknown as PluginInstallerService,
  );
  let archive: Buffer;
  let candidate: {
    id: string;
    type: string;
    version: string;
    sha256: string;
    downloadUrl: string;
    compatibility: { pluginApiVersion: number; minimumPanelVersion: string };
  };
  const input = () => ({
    version: candidate.version,
    sha256: candidate.sha256,
  });
  beforeEach(() => {
    jest.resetAllMocks();
    archive = zip();
    candidate = {
      id,
      type: 'language',
      version: manifest.version,
      sha256: createHash('sha256').update(archive).digest('hex'),
      downloadUrl:
        'https://github.com/Tyravex/tyravex-plugins/releases/download/de/plugin.zip',
      compatibility: manifest.compatibility,
    };
    sources.getById.mockResolvedValue({
      isOfficial: true,
      status: 'ENABLED',
      url: 'https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json',
    });
    registry.getOfficialRegistry.mockResolvedValue({ plugins: [candidate] });
    prisma.plugin.findUnique.mockResolvedValue(null);
    packages.download.mockResolvedValue(archive);
    installer.installLanguagePackage.mockResolvedValue({
      id,
      status: 'INSTALLED',
    });
  });
  it('pins real ZIP bytes, identity and provenance before calling the existing installer', async () => {
    expect(await service.install(id, input())).toEqual({
      id,
      status: 'INSTALLED',
    });
    expect(sources.getById).toHaveBeenCalledWith('official');
    expect(registry.getOfficialRegistry).toHaveBeenCalledWith(true);
    expect(packages.download).toHaveBeenCalledWith(candidate.downloadUrl);
    expect(installer.installLanguagePackage).toHaveBeenCalledWith(
      archive,
      'https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json',
    );
  });
  it.each(['version', 'sha256'] as const)(
    'rejects a changed %s before downloading',
    async (key) => {
      const request = input();
      request[key] = key === 'version' ? '1.0.0' : '0'.repeat(64);
      await expect(service.install(id, request)).rejects.toThrow(
        'PLUGIN_CATALOG_CHANGED',
      );
      expect(packages.download).not.toHaveBeenCalled();
    },
  );
  it('forwards inactive installation only after verifying the pinned official package', async () => {
    await service.install(id, { ...input(), startDisabled: true });
    expect(installer.installLanguagePackage).toHaveBeenCalledWith(
      archive,
      'https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json',
      { startDisabled: true },
    );
  });
  it('rejects a missing entry without trusting a client-selected package', async () => {
    await expect(service.install('unknown', input())).rejects.toThrow(
      'PLUGIN_CATALOG_NOT_FOUND',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('does not download an already installed plugin', async () => {
    prisma.plugin.findUnique.mockResolvedValue({ id });
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_ALREADY_INSTALLED',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects unsupported executable package types', async () => {
    candidate.type = 'integration';
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_CATALOG_TYPE_UNSUPPORTED',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects incompatible catalog declarations before downloading', async () => {
    candidate.compatibility = {
      ...manifest.compatibility,
      pluginApiVersion: 999,
    };
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_COMPATIBILITY_API_MISMATCH',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects disabled sources', async () => {
    sources.getById.mockResolvedValue({ isOfficial: true, status: 'DISABLED' });
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_REPOSITORY_DISABLED',
    );
    expect(packages.download).not.toHaveBeenCalled();
  });
  it('rejects changed archive bytes without invoking the installer', async () => {
    packages.download.mockResolvedValue(Buffer.from('tampered'));
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_CATALOG_CHECKSUM_MISMATCH',
    );
    expect(installer.installLanguagePackage).not.toHaveBeenCalled();
  });
  it.each(['id', 'version'] as const)(
    'rejects a manifest %s mismatch even with a matching ZIP checksum',
    async (key) => {
      const altered = zip({
        ...manifest,
        [key]: key === 'id' ? 'another.plugin' : '0.0.1',
      });
      candidate.sha256 = createHash('sha256').update(altered).digest('hex');
      packages.download.mockResolvedValue(altered);
      await expect(service.install(id, input())).rejects.toThrow(
        'PLUGIN_CATALOG_PACKAGE_MISMATCH',
      );
      expect(installer.installLanguagePackage).not.toHaveBeenCalled();
    },
  );
  it('rejects a valid language ZIP advertised as a theme', async () => {
    candidate.type = 'theme';
    await expect(service.install(id, input())).rejects.toThrow(
      'PLUGIN_CATALOG_PACKAGE_MISMATCH',
    );
    expect(installer.installLanguagePackage).not.toHaveBeenCalled();
  });
  it('does not write anything when the package download fails', async () => {
    packages.download.mockRejectedValue(new Error('Offline'));
    await expect(service.install(id, input())).rejects.toThrow('Offline');
    expect(installer.installLanguagePackage).not.toHaveBeenCalled();
  });
});
