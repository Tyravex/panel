import type { SetupOnboardingItemInput } from '@shared/types';
import { OnboardingCatalogService } from '../onboarding-catalog.service';
import { TYRAVEX_EGGS_INDEX } from '@/modules/eggs/catalog/egg-source';

jest.mock('@/modules/plugins/functional/native-plugin-registry', () => {
  const manifest = {
    id: 'example.bundled',
    name: 'Bundled',
    version: '1.0.0',
    compatibility: { pluginApiVersion: 1, minimumPanelVersion: '0.0.0' },
    presentation: {
      defaultLanguage: 'en',
      locales: {
        en: { name: 'Plugin English', description: 'Owned English' },
        pl: { name: 'Polska nazwa', description: 'Polski opis' },
      },
    },
  };
  const definitions = [
    { manifest },
    {
      manifest: {
        ...manifest,
        id: 'example.too-new',
        compatibility: { pluginApiVersion: 999, minimumPanelVersion: '0.0.0' },
      },
    },
  ];
  return {
    NATIVE_PLUGIN_DEFINITIONS: definitions,
    nativePluginDefinition: (id: string) =>
      definitions.find((definition) => definition.manifest.id === id),
  };
});

describe('backend fixed official onboarding sources', () => {
  const candidate = {
    id: 'example.french',
    type: 'language',
    name: 'French',
    description: 'French language',
    version: '1.0.0',
    sha256: 'a'.repeat(64),
    downloadUrl:
      'https://github.com/Tyravex/tyravex-plugins/releases/download/fr-v1.0.0/fr.zip',
  };
  const db = {
    plugin: { findMany: jest.fn() },
    eggRepository: { findFirst: jest.fn() },
    egg: { findMany: jest.fn() },
  };
  const registry = { getOfficialRegistry: jest.fn() };
  const sync = { preview: jest.fn() };
  let service: OnboardingCatalogService;
  beforeEach(() => {
    jest.resetAllMocks();
    db.plugin.findMany.mockResolvedValue([]);
    db.eggRepository.findFirst.mockResolvedValue({ id: 'official' });
    db.egg.findMany.mockResolvedValue([]);
    registry.getOfficialRegistry.mockResolvedValue({
      plugins: [
        candidate,
        { ...candidate, id: 'example.not-bundled', type: 'integration' },
      ],
    });
    sync.preview.mockResolvedValue({
      entries: [
        {
          key: 'example.egg',
          name: 'Example Egg',
          version: '1.0.0',
          state: 'NEW',
          manifest: { name: 'Example Egg' },
          sha256: 'b'.repeat(64),
        },
      ],
    });
    service = new OnboardingCatalogService(
      db as never,
      registry as never,
      sync as never,
    );
  });
  it('only offers bundled compatible native code and keeps plugin-owned localized presentation', async () => {
    const catalog = await service.get();
    expect(
      catalog.plugins.find((item) => item.id === 'example.bundled'),
    ).toMatchObject({
      state: 'AVAILABLE',
      source: 'BUNDLED',
      presentation: { locales: { pl: { name: 'Polska nazwa' } } },
    });
    expect(
      catalog.plugins.find((item) => item.id === 'example.too-new'),
    ).toMatchObject({
      state: 'UNAVAILABLE',
      reason: 'PLUGIN_COMPATIBILITY_API_MISMATCH',
    });
    expect(
      catalog.plugins.some((item) => item.id === 'example.not-bundled'),
    ).toBe(false);
    expect(db.eggRepository.findFirst).toHaveBeenCalledWith({
      where: {
        url: TYRAVEX_EGGS_INDEX,
        isOfficial: true,
        archivedAt: null,
        status: 'ENABLED',
      },
      select: { id: true },
    });
    expect(sync.preview).toHaveBeenCalledWith('official');
    expect(db.eggRepository).not.toHaveProperty('create');
  });
  it('keeps bundled choices available when the official network catalog fails, without claiming Eggs are available', async () => {
    registry.getOfficialRegistry.mockRejectedValue(
      new Error('private upstream details'),
    );
    db.eggRepository.findFirst.mockResolvedValue(null);
    const catalog = await service.get();
    expect(
      catalog.plugins.some(
        (item) => item.id === 'example.bundled' && item.state === 'AVAILABLE',
      ),
    ).toBe(true);
    expect(catalog.eggs).toEqual([]);
    expect(catalog.errors).toEqual([
      'SETUP_ONBOARDING_PLUGIN_CATALOG_UNAVAILABLE',
      'SETUP_ONBOARDING_EGG_CATALOG_UNAVAILABLE',
    ]);
    expect(JSON.stringify(catalog)).not.toContain('private upstream');
  });
  it('revalidates selected official versions and hashes with a forced registry refresh before download', async () => {
    const input: SetupOnboardingItemInput = {
      kind: 'plugin',
      id: candidate.id,
      version: candidate.version,
      sha256: candidate.sha256,
      requestId: 'aa984829-21de-4eab-88c4-7f6fe03fc751',
    };
    expect(await service.languageCandidate(input)).toEqual(candidate);
    expect(registry.getOfficialRegistry).toHaveBeenCalledWith(true);
    await expect(
      service.languageCandidate({ ...input, sha256: 'c'.repeat(64) }),
    ).rejects.toThrow('SETUP_ONBOARDING_CATALOG_CHANGED');
    await expect(
      service.languageCandidate({ ...input, id: 'example.not-bundled' }),
    ).rejects.toThrow('SETUP_ONBOARDING_ITEM_UNAVAILABLE');
  });
});
