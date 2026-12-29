import hytale from '../../test/fixtures/catalog-v2/hytale.json';
import sevenDays from '../../test/fixtures/catalog-v2/seven-days.json';
import { adaptRepositoryEgg } from '../egg-repository.adapter';
import { validateEggManifest } from '../../egg-manifest.validator';

describe('Dedicated game catalog recipes', () => {
  it.each([hytale, sevenDays])(
    'imports the complete fixed recipe with artwork ($metadata.id)',
    (raw) => {
      const manifest = adaptRepositoryEgg(raw);
      expect(() => validateEggManifest(manifest)).not.toThrow();
      expect(manifest.artwork).toEqual(raw.artwork);
      expect(manifest.network?.mode).toBe('required');
    },
  );
  it.each([hytale, sevenDays])(
    'rejects arbitrary runtime commands ($metadata.id)',
    (raw) => {
      const invalid = JSON.parse(JSON.stringify(raw)) as typeof raw;
      invalid.lifecycle.start.executable = 'sh';
      expect(() => adaptRepositoryEgg(invalid)).toThrow();
    },
  );
  it('rejects substitutions of downloader or Steam application', () => {
    expect(() =>
      adaptRepositoryEgg({
        ...hytale,
        provisioning: {
          ...hytale.provisioning,
          downloaderUrl: 'https://evil.invalid/download',
        },
      }),
    ).toThrow();
    expect(() =>
      adaptRepositoryEgg({
        ...sevenDays,
        provisioning: { ...sevenDays.provisioning, appId: 896660 },
      }),
    ).toThrow();
  });
});
