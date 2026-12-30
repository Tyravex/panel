import raw from './fixtures/catalog-v2/limbo.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed Limbo ALPHA lobby', () => {
  const recipe = nativeArchiveRecipe('tyravex.limbo.vanilla')!;
  it('pins the provider JAR/main class and one allocated TCP port', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual(['tcp']);
    expect(recipe.javaMajor).toBe(21);
    expect(recipe.artifact.mainClass).toBe('com.loohp.limbo.Limbo');
    expect(recipe.stopCommand).toBe('stop');
    expect(manifest.name).toContain('ALPHA');
    expect(nativeArchiveEnvironment(recipe, {})).toMatchObject({
      MAX_PLAYERS: '16',
    });
  });
  it('rejects runtime, entrypoint, digest, allocation and startup substitutions', () => {
    for (const values of [{ MAX_PLAYERS: '0' }, { PORT: '1' }] as Record<
      string,
      string
    >[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => (v.provisioning.javaMajor = 17),
      (v: typeof raw) =>
        (v.provisioning.artifact.mainClass = 'unreviewed.Class'),
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => v.lifecycle.start.args.push('--port=1'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
