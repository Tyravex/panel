import raw from './fixtures/catalog-v2/mindustry.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed Mindustry Java server', () => {
  const recipe = nativeArchiveRecipe('tyravex.mindustry.vanilla')!;
  it('pins the JAR, Java runtime and allocated TCP/UDP contract', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual([
      'tcp',
      'udp',
    ]);
    expect(recipe.javaMajor).toBe(21);
    expect(recipe.artifact.bytes).toBe(19359009);
    expect(recipe.stopCommand).toBe('exit');
    expect(nativeArchiveEnvironment(recipe, {})).toMatchObject({
      MAX_PLAYERS: '16',
    });
  });
  it('rejects command separators, unknown ports, runtime and artifact substitutions', () => {
    for (const values of [
      { SERVER_NAME: 'name,exit' },
      { MAX_PLAYERS: '0' },
      { PORT: '1' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => (v.provisioning.javaMajor = 17),
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => v.lifecycle.start.args.push('exit'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
