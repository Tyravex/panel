import { validateLanguagePluginManifest } from '../../languages/language-plugin-manifest';
import { validateThemePluginManifest } from '@/modules/themes/plugin/theme-plugin-manifest';
import { baseThemeTokens } from '@/modules/themes/theme-tokens';
import { MarketplaceRegistryService } from '../../marketplace/marketplace-registry.service';
import { parseCommunityRegistry } from '../../marketplace/marketplace-community-registry.validation';
import {
  parseNativePluginCatalog,
  NATIVE_SOURCE_REPOSITORY,
} from '../../marketplace/native/native-plugin-catalog.validation';

const presentation = {
  defaultLanguage: 'en',
  locales: {
    en: { name: 'Example', description: 'A plugin description.' },
    de: { name: 'Beispiel', description: 'Eine Beschreibung des Plugins.' },
  },
};
const language = {
  schemaVersion: 1,
  id: 'community.example',
  type: 'language',
  version: '1.0.0',
  language: { code: 'fr', name: 'French', nativeName: 'Français' },
  translations: { namespace: 'translation', path: './locales/fr.json' },
};
const theme = {
  schemaVersion: 1,
  id: 'community.example',
  type: 'theme',
  version: '1.0.0',
  themes: [{ key: 'example', name: 'Example', tokens: baseThemeTokens }],
};
const community = {
  id: 'community.example',
  name: 'Example',
  description: 'Description',
  type: 'language',
  version: '1.0.0',
  downloadUrl: 'https://downloads.example.org/plugin.zip',
  sha256: 'a'.repeat(64),
};
const native = {
  id: 'tyravex.example',
  name: 'Example',
  version: '1.0.0',
  type: 'integration',
  runtime: 'native',
  distribution: 'source',
  repositoryUrl: NATIVE_SOURCE_REPOSITORY,
  path: 'integrations/example',
  languages: ['en', 'de'],
  requiresHostIntegration: true,
};

describe('Optional presentation metadata in packages and catalogs', () => {
  afterEach(() => jest.restoreAllMocks());
  it('keeps old package manifests valid and accepts bounded localized names and descriptions', () => {
    for (const manifest of [language, theme]) {
      const validate =
        manifest.type === 'language'
          ? validateLanguagePluginManifest
          : validateThemePluginManifest;
      expect(validate(manifest)).toBe(true);
      expect(validate({ ...manifest, presentation })).toBe(true);
      expect(
        validate({
          ...manifest,
          presentation: { ...presentation, locales: {} },
        }),
      ).toBe(false);
    }
  });
  it('preserves validated presentation text without trusting remote executable or installed-state claims', () => {
    const result = parseCommunityRegistry({
      schemaVersion: 1,
      plugins: [{ ...community, presentation, installed: true }],
    });
    expect(result.plugins[0].presentation).toEqual(presentation);
    expect(result.plugins[0]).not.toHaveProperty('installed');
    const nativeResult = parseNativePluginCatalog({
      schemaVersion: 1,
      plugins: [
        { ...native, presentation, installed: true, compiledVersion: '9.0.0' },
      ],
    });
    expect(nativeResult[0].presentation).toEqual(presentation);
    expect(nativeResult[0]).not.toHaveProperty('installed');
    expect(nativeResult[0]).not.toHaveProperty('compiledVersion');
  });
  it.each([
    { defaultLanguage: 'pl', locales: presentation.locales },
    {
      ...presentation,
      locales: { en: { name: '', description: 'Description' } },
    },
    { ...presentation, storagePath: '../private' },
  ])('rejects malformed optional registry metadata: %j', (invalid) => {
    expect(() =>
      parseCommunityRegistry({
        schemaVersion: 1,
        plugins: [{ ...community, presentation: invalid }],
      }),
    ).toThrow();
    expect(() =>
      parseNativePluginCatalog({
        schemaVersion: 1,
        plugins: [{ ...native, presentation: invalid }],
      }),
    ).toThrow();
  });
  it('preserves valid official registry metadata and rejects malformed presentation with a public package error', async () => {
    const official = {
      ...community,
      downloadUrl:
        'https://github.com/Tyravex/tyravex-plugins/releases/download/example-v1.0.0/example.zip',
      presentation,
    };
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify({ schemaVersion: 1, plugins: [official] })),
      );
    expect(
      (await new MarketplaceRegistryService().getOfficialRegistry()).plugins[0]
        .presentation,
    ).toEqual(presentation);
    fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          schemaVersion: 1,
          plugins: [
            {
              ...official,
              presentation: { defaultLanguage: 'pl', locales: {} },
            },
          ],
        }),
      ),
    );
    await expect(
      new MarketplaceRegistryService().getOfficialRegistry(),
    ).rejects.toThrow('Official plugin registry is unavailable or invalid');
  });
});
