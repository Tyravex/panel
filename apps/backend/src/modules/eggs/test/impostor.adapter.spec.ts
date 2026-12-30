import raw from './fixtures/catalog-v2/impostor.json';
import { nativeArchiveRecipe } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed Impostor contract', () => {
  it('pins ASP.NET Core 10, paired TCP/UDP and no shell input', () => {
    const recipe = nativeArchiveRecipe(raw.metadata.id)!;
    const manifest = adaptRepositoryEgg(raw);
    expect(recipe.dotnetMajor).toBe(10);
    expect(recipe.consoleInput).toBeUndefined();
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(recipe.ports.map((p) => p.protocol)).toEqual(['udp', 'tcp']);
  });
  it('rejects runtime, artifact, allocation and startup substitutions', () => {
    for (const change of [
      (v: typeof raw) => (v.provisioning.dotnetMajor = 8),
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => v.lifecycle.start.args.push('--port=1' as never),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
