import { SpongeVanillaSoftwareProvider } from '../providers/spongevanilla-software.provider';
import {
  isMinecraftSoftwareArtifact,
  minecraftExtensionSupport,
  spongeVanillaArtifact,
} from '@shared/types';

describe('SpongeVanilla accepted artifact boundary', () => {
  const provider = new SpongeVanillaSoftwareProvider();
  it('selects only the accepted game/build and returns independent snapshots', () => {
    const expected = spongeVanillaArtifact();
    expect(provider.versions()).toEqual(['26.4.1']);
    expect(provider.resolve('26.4.1')).toEqual(expected);
    const changed = provider.resolve('26.4.1');
    changed.url = 'https://invalid.example/server.jar';
    expect(provider.resolve('26.4.1')).toEqual(expected);
    expect(() => provider.resolve('26.3')).toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
    expect(() => provider.resolve('26.4.1', 'latest')).toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
  });
  it('rejects artifact substitution across transport and does not expose Bukkit installers', () => {
    const artifact = spongeVanillaArtifact();
    expect(isMinecraftSoftwareArtifact(artifact)).toBe(true);
    for (const patch of [
      { bytes: artifact.bytes! + 1 },
      { sha256: 'a'.repeat(64) },
      { url: artifact.url + '?x=1' },
      { gameVersion: '26.3' },
      { loader: 'forge' },
    ])
      expect(isMinecraftSoftwareArtifact({ ...artifact, ...patch })).toBe(
        false,
      );
    expect(minecraftExtensionSupport('spongevanilla')).toBeNull();
  });
});
