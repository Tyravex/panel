import raw from '../../test/fixtures/catalog-v2/arclight.json';
import { adaptMinecraftEgg } from '../minecraft-egg.adapter';
import { validateCatalogOptions } from '../egg-catalog-options';
import { arclightArtifact, ARCLIGHT_PROFILE_OPTIONS } from '@shared/types';
import { ArclightSoftwareProvider } from '@/modules/services/software/providers/arclight-software.provider';

describe('Reviewed Arclight loader boundary', () => {
  it('adapts one Egg into the two tested Java21 loader profiles', () => {
    const egg = adaptMinecraftEgg(raw);
    expect(egg.resources.memoryMb).toBe(4096);
    expect(egg.catalog?.defaultProfile).toBe('neoforge');
    expect(egg.catalog?.profiles.map((row) => row.id)).toEqual([
      'neoforge',
      'fabric',
    ]);
    expect(() => validateCatalogOptions(egg.catalog)).not.toThrow();
  });
  it.each(['forge', 'nightly', 'neoforge;sh'])(
    'rejects untested or injected profile %s',
    (profile) => {
      const value = structuredClone(raw);
      value.provisioning.profiles[0] = profile;
      expect(() => adaptMinecraftEgg(value)).toThrow(
        'Unsupported Minecraft loader profiles',
      );
    },
  );
  it('rejects catalog-controlled commands, runtime substitutions and profile mutations', () => {
    const original = adaptMinecraftEgg(raw).catalog!;
    const mutations = [
      (value: typeof original) => {
        value.profiles[0].startup.entrypoint = 'evil.jar';
      },
      (value: typeof original) => {
        value.profiles[0].install = { mode: 'nodejs', packageManager: 'npm' };
      },
      (value: typeof original) => {
        value.defaultProfile = 'forge';
      },
      (value: typeof original) => {
        value.versions[0].image = 'eclipse-temurin:25-jdk';
      },
    ];
    for (const change of mutations) {
      const value = structuredClone(original);
      change(value);
      expect(() => validateCatalogOptions(value)).toThrow();
    }
  });
  it('resolves both exact reviewed assets without a network or nightly fallback', () => {
    const provider = new ArclightSoftwareProvider();
    expect(provider.versions()).toEqual(['1.21.1']);
    for (const row of ARCLIGHT_PROFILE_OPTIONS)
      expect(provider.resolve('1.21.1', row.engineVersion)).toEqual(
        arclightArtifact(row.id),
      );
    expect(() => provider.resolve('1.21.1', 'forge-1.0.1')).toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
    expect(() => provider.resolve('1.21.2')).toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
  });
});
