import raw from './fixtures/catalog-v2/openra.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('OpenRA headless variants', () => {
  const recipe = nativeArchiveRecipe('tyravex.openra.vanilla')!;
  it('adapts one pinned source-build Egg with three reviewed mods', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe(
      'native-archive',
    );
    expect(recipe.dotnetMajor).toBe(10);
    expect(recipe.consoleInput).toBe(false);
    for (const mod of ['ra', 'cnc', 'd2k'])
      expect(nativeArchiveEnvironment(recipe, { GAME_MOD: mod }).GAME_MOD).toBe(
        mod,
      );
    expect(raw.artwork.banners).toHaveLength(2);
    expect(recipe.args.join(' ')).not.toContain('JOIN_PASSWORD');
  });
  it('rejects mod paths, malformed secrets and alternate allocation', () => {
    for (const values of [
      { GAME_MOD: '../ra' },
      { GAME_MOD: 'ts' },
      { SERVER_NAME: 'a#b' },
      { JOIN_PASSWORD: 'short' },
      { JOIN_PASSWORD: 'password: injected' },
      { LISTEN_PORT: '1235' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    const changed = structuredClone(raw);
    changed.provisioning.artifact.sha256 = '0'.repeat(64);
    expect(() => adaptRepositoryEgg(changed)).toThrow();
  });
});
