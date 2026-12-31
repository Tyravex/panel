import raw from './fixtures/catalog-v2/nanolimbo.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed standalone NanoLimbo lobby', () => {
  const recipe = nativeArchiveRecipe('tyravex.nanolimbo.vanilla')!;
  it('pins the official JAR and allocated TCP without survival engine tools', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual(['tcp']);
    expect(recipe.artifact.mainClass).toBe('ua.nanit.limbo.NanoLimbo');
    expect(recipe.javaMajor).toBe(21);
    expect(recipe.stopCommand).toBe('stop');
    expect(nativeArchiveEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex NanoLimbo',
      MAX_PLAYERS: '16',
    });
  });
  it('rejects alternate executables, artifact bytes, runtime and allocations', () => {
    for (const values of [
      { PORT: '1' },
      { MAX_PLAYERS: '0' },
      { MAX_PLAYERS: '257' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => (v.provisioning.javaMajor = 17),
      (v: typeof raw) => (v.provisioning.artifact.mainClass = 'Other.Class'),
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => v.provisioning.artifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => v.lifecycle.start.args.push('--unreviewed'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
