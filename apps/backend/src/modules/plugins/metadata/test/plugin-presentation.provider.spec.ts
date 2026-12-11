import { NATIVE_PLUGIN_DEFINITIONS } from '../../functional/native-plugin-registry';
import { PluginPresentationProvider } from '../plugin-presentation.provider';
import { baseThemeTokens } from '@/modules/themes/theme-tokens';

const presentation = {
  defaultLanguage: 'en' as const,
  locales: {
    en: { name: 'Example', description: 'A display-only plugin description.' },
    pl: { name: 'Przykład', description: 'Opis dodatku.' },
  },
};
const identity = (extra = {}) => ({
  id: 'community.example',
  type: 'LANGUAGE',
  version: '1.0.0',
  status: 'INSTALLED',
  storagePath: 'owned/package',
  updatedAt: new Date('2026-12-05'),
  ...extra,
});
const manifest = (extra = {}) => ({
  schemaVersion: 1,
  id: 'community.example',
  version: '1.0.0',
  type: 'language',
  presentation,
  language: { code: 'fr', name: 'French', nativeName: 'Français' },
  translations: { namespace: 'translation', path: './locales/fr.json' },
  ...extra,
});

describe('Optional installed plugin presentation', () => {
  it('resolves known plugins without filesystem or manifest reads in every state', async () => {
    const reader = jest.fn();
    const provider = new PluginPresentationProvider(reader);
    for (const { manifest } of NATIVE_PLUGIN_DEFINITIONS)
      expect(
        await provider.get(
          identity({
            id: manifest.id,
            version: manifest.version,
            type: 'INTEGRATION',
            status: 'DISABLED',
            storagePath: `native/${manifest.id}`,
          }),
        ),
      ).toEqual(manifest.presentation);
    expect(reader).not.toHaveBeenCalled();
  });
  it('coalesces reads, returns independent safe copies and refreshes on registry revision or installation-path changes', async () => {
    const reader = jest.fn().mockResolvedValue(manifest());
    const provider = new PluginPresentationProvider(reader);
    const [first, second] = await Promise.all([
      provider.get(identity()),
      provider.get(identity()),
    ]);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(first).toEqual(presentation);
    first!.locales.en.name = 'changed';
    expect(second!.locales.en.name).toBe('Example');
    expect((await provider.get(identity()))!.locales.en.name).toBe('Example');
    await provider.get(identity({ updatedAt: new Date('2026-12-06') }));
    await provider.get(identity({ storagePath: 'replacement/package' }));
    expect(reader).toHaveBeenCalledTimes(3);
  });
  it.each([
    { id: 'another.plugin' },
    { type: 'theme' },
    { version: '2.0.0' },
    { presentation: { defaultLanguage: 'en', locales: {} } },
    { presentation: { ...presentation, storagePath: 'private' } },
  ])('ignores mismatched or invalid manifests: %j', async (extra) => {
    const reader = jest.fn().mockResolvedValue(manifest(extra));
    expect(
      await new PluginPresentationProvider(reader).get(identity()),
    ).toBeUndefined();
  });
  it.each(['FAILED', 'INSTALLING', 'UNINSTALLING'])(
    'does not read incomplete plugin files: %s',
    async (status) => {
      const reader = jest.fn();
      expect(
        await new PluginPresentationProvider(reader).get(identity({ status })),
      ).toBeUndefined();
      expect(reader).not.toHaveBeenCalled();
    },
  );
  it('allows supported theme metadata but never reads unknown native code', async () => {
    const reader = jest.fn().mockResolvedValue({
      schemaVersion: 1,
      id: 'community.example',
      version: '1.0.0',
      type: 'theme',
      presentation,
      themes: [{ key: 'example', name: 'Example', tokens: baseThemeTokens }],
    });
    const provider = new PluginPresentationProvider(reader);
    expect(
      await provider.get(identity({ type: 'THEME', status: 'DISABLED' })),
    ).toEqual(presentation);
    expect(
      await provider.get(
        identity({
          type: 'INTEGRATION',
          storagePath: 'native/community.example',
        }),
      ),
    ).toBeUndefined();
    expect(reader).toHaveBeenCalledTimes(1);
  });
  it('bounds negative and positive caches and never exposes reader errors', async () => {
    let now = 1000;
    const reader = jest
      .fn()
      .mockRejectedValue(new Error('D:/private/secret path'));
    const provider = new PluginPresentationProvider(reader, () => now);
    expect(await provider.get(identity())).toBeUndefined();
    expect(await provider.get(identity())).toBeUndefined();
    expect(reader).toHaveBeenCalledTimes(1);
    now += 30_001;
    reader.mockResolvedValue(manifest());
    expect(await provider.get(identity())).toEqual(presentation);
    now += 5 * 60_000 + 1;
    expect(await provider.get(identity())).toEqual(presentation);
    expect(reader).toHaveBeenCalledTimes(3);
  });
  it('keeps eight physical read reservations through deadlines and revision changes', async () => {
    jest.useFakeTimers();
    const finish: Array<(value: unknown) => void> = [];
    const reader = jest
      .fn()
      .mockImplementation(
        () => new Promise<unknown>((resolve) => finish.push(resolve)),
      );
    const provider = new PluginPresentationProvider(reader);
    try {
      const attempts = Array.from({ length: 8 }, (_, index) =>
        provider.get(identity({ storagePath: `owned${index}/package` })),
      );
      await jest.advanceTimersByTimeAsync(801);
      expect(await Promise.all(attempts)).toEqual(Array(8).fill(undefined));
      expect(
        await provider.get(identity({ updatedAt: new Date('2026-12-06') })),
      ).toBeUndefined();
      expect(reader).toHaveBeenCalledTimes(8);
      finish[0](manifest());
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      const next = provider.get(
        identity({ updatedAt: new Date('2026-12-07') }),
      );
      expect(reader).toHaveBeenCalledTimes(9);
      for (const resolve of finish) resolve(manifest());
      expect(await next).toEqual(presentation);
    } finally {
      for (const resolve of finish) resolve(manifest());
      jest.useRealTimers();
    }
  });
});
