// Parse catalog JSON inside the test realm, matching actual repository transport.
import raw from './fixtures/catalog-v2/counter-strike-1-6-vanilla.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  steamGameRecipe,
  steamGameInstallationCapability,
} from '@shared/types';
describe('ReHLDS profile of CS 1.6', () => {
  const recipe = steamGameRecipe('tyravex.counterstrike16.vanilla')!;
  it('imports one Egg with fixed Vanilla and ReHLDS profiles and an explicit newer-agent contract', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.profiles.map((p) => p.id)).toEqual([
      'vanilla',
      'rehlds',
    ]);
    expect(steamGameInstallationCapability(recipe, 'rehlds')).toBe(
      'service.steamcmd.counter-strike-1-6.rehlds.v1',
    );
    expect(steamGameInstallationCapability(recipe, null)).toBe(
      'service.steamcmd.counter-strike-1-6-vanilla.v1',
    );
    expect(steamGameInstallationCapability(recipe, 'vanilla')).toBe(
      steamGameInstallationCapability(recipe, null),
    );
  });
  it('keeps the previous no-profile Vanilla manifest importable', () => {
    const old = JSON.parse(JSON.stringify(raw)) as typeof raw as Partial<
      typeof raw
    >;
    delete old.profiles;
    const manifest = adaptRepositoryEgg(old);
    expect(manifest.catalog!.profiles).toEqual([]);
  });
  it('rejects alternate profile subsets, engine artifacts, branch and network substitutions', () => {
    for (const modify of [
      (v: typeof raw) => {
        v.profiles = v.profiles.slice(1);
      },
      (v: typeof raw) => {
        v.profiles[1].id = 'unreviewed';
      },
      (v: typeof raw) => {
        v.provisioning.branch = 'steam_legacy';
      },
      (v: typeof raw) => {
        v.network.ports[0].containerPort = 22;
      },
      (v: typeof raw) => {
        v.lifecycle.start.executable = 'sh';
      },
    ]) {
      const value = JSON.parse(JSON.stringify(raw)) as typeof raw;
      modify(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
});
