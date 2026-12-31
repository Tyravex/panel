import raw from './fixtures/catalog-v2/luanti.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed Luanti Minetest Game', () => {
  const recipe = nativeArchiveRecipe('tyravex.luanti.minetest')!;
  it('pins engine and game with one allocated UDP endpoint', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual(['udp']);
    expect(recipe.artifact.bytes).toBe(2697648);
    expect(recipe.supportArtifact?.bytes).toBe(3333022);
    expect(recipe.consoleInput).toBeUndefined();
    expect(nativeArchiveEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex Luanti',
      MAX_PLAYERS: '8',
      LAN_ONLY: 'true',
    });
  });
  it('rejects altered packages, port and lifecycle', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.artifact.bytes++,
      (v: typeof raw) => v.provisioning.supportArtifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => v.lifecycle.start.args.push('--disable-sandbox'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      { SERVER_NAME: '"""' },
      { SERVER_NAME: ' { ' },
      { SERVER_NAME: 'bad\u2028name' },
      { PORT: '1' },
      { MAX_PLAYERS: '0' },
      { MAX_PLAYERS: '65' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
});
