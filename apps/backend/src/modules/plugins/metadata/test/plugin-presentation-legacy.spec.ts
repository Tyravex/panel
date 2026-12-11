import { MarketplaceRegistryService } from '../../marketplace/marketplace-registry.service';
import { PluginPresentationProvider } from '../plugin-presentation.provider';
import type { MarketplacePlugin } from '@shared/types';
import { NATIVE_PLUGIN_DEFINITIONS } from '../../functional/native-plugin-registry';

const plugin = {
  id: 'tyravex.language.german',
  type: 'LANGUAGE',
  version: '1.2.0',
  status: 'INSTALLED',
  storagePath: 'owned/package',
  updatedAt: new Date('2026-12-05'),
};
const legacy = {
  schemaVersion: 1,
  id: plugin.id,
  type: 'language',
  version: plugin.version,
  language: { code: 'de', name: 'German', nativeName: 'Deutsch' },
  translations: { namespace: 'translation', path: './locales/de.json' },
};
const entry: MarketplacePlugin = {
  id: plugin.id,
  type: 'language',
  version: plugin.version,
  name: 'German language',
  description: 'German translations.',
  downloadUrl:
    'https://github.com/Tyravex/tyravex-plugins/releases/download/german-v1.2.0/german.zip',
  sha256: 'a'.repeat(64),
};

describe('Plugin-owned metadata and bounded legacy display fallbacks', () => {
  afterEach(() => jest.restoreAllMocks());
  it('uses the language name of a legacy package offline, then exact warm catalog data without re-reading files', async () => {
    const read = jest.fn().mockResolvedValue(legacy);
    let cached: MarketplacePlugin | undefined;
    const provider = new PluginPresentationProvider(
      read,
      undefined,
      () => cached,
    );
    expect(await provider.getMetadata(plugin)).toEqual({
      name: 'German',
      description: '',
    });
    cached = entry;
    expect(await provider.getMetadata(plugin)).toEqual({
      name: entry.name,
      description: entry.description,
    });
    cached = undefined;
    expect(await provider.getMetadata(plugin)).toEqual({
      name: 'German',
      description: '',
    });
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('prefers explicit package names and descriptions and never repairs malformed packages from a registry', async () => {
    const cached = jest.fn().mockReturnValue(entry);
    for (const raw of [
      { ...legacy, id: 'another.plugin' },
      { ...legacy, version: '1.3.0' },
      { ...legacy, presentation: {} },
      {
        ...legacy,
        translations: { namespace: 'translation', path: '../private.json' },
      },
      { ...legacy, name: 'Private\u0000' },
    ])
      expect(
        await new PluginPresentationProvider(
          jest.fn().mockResolvedValue(raw),
          undefined,
          cached,
        ).getMetadata(plugin),
      ).toBeUndefined();
    expect(cached).not.toHaveBeenCalled();
    expect(
      await new PluginPresentationProvider(
        jest.fn().mockResolvedValue({
          ...legacy,
          name: 'Package name',
          description: 'Package description.',
        }),
        undefined,
        cached,
      ).getMetadata(plugin),
    ).toEqual({ name: 'Package name', description: 'Package description.' });
    expect(cached).not.toHaveBeenCalled();
  });
  it.each([{ id: 'another.plugin' }, { version: '1.3.0' }, { type: 'theme' }])(
    'never borrows names or translations from a different catalog identity: %j',
    async (different) => {
      const provider = new PluginPresentationProvider(
        jest.fn().mockResolvedValue(legacy),
        undefined,
        () => ({ ...entry, ...different }),
      );
      expect(await provider.getMetadata(plugin)).toEqual({
        name: 'German',
        description: '',
      });
    },
  );
  it('reads supported native versions from their own manifests, without trusting arbitrary registration paths or future versions', async () => {
    const reader = jest.fn();
    const provider = new PluginPresentationProvider(reader);
    for (const { manifest } of NATIVE_PLUGIN_DEFINITIONS) {
      const current = {
        ...plugin,
        id: manifest.id,
        type: 'INTEGRATION',
        storagePath: `native/${manifest.id}`,
        version: manifest.version,
      };
      for (const version of [
        manifest.version,
        ...(manifest.compatibleInstalledVersions ?? []),
      ]) {
        const result = await provider.getMetadata({ ...current, version });
        expect(result).toMatchObject({
          name: manifest.name,
          description: manifest.description,
          presentation: manifest.presentation,
        });
      }
      for (const invalid of [
        { storagePath: 'untrusted/package' },
        { type: 'LANGUAGE', storagePath: '' },
        { version: '99.0.0' },
      ])
        expect(
          await provider.getMetadata({ ...current, ...invalid }),
        ).toBeUndefined();
    }
    expect(reader).not.toHaveBeenCalled();
  });
  it('never fetches a registry to display a legacy installed record and refuses expired or mismatched cached entries', async () => {
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ schemaVersion: 1, plugins: [entry] })),
      );
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
    const registry = new MarketplaceRegistryService();
    const provider = new PluginPresentationProvider(
      jest.fn().mockResolvedValue(legacy),
      undefined,
      (row) => registry.getCachedPluginMetadata(row.id, row.version, row.type),
    );
    expect(await provider.getMetadata(plugin)).toEqual({
      name: 'German',
      description: '',
    });
    expect(fetch).not.toHaveBeenCalled();
    await registry.getOfficialRegistry();
    expect(await provider.getMetadata(plugin)).toEqual({
      name: entry.name,
      description: entry.description,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(
      registry.getCachedPluginMetadata(plugin.id, '1.3.0', 'LANGUAGE'),
    ).toBeUndefined();
    clock.mockReturnValue(1000 + 15 * 60_000);
    expect(await provider.getMetadata(plugin)).toEqual({
      name: 'German',
      description: '',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
