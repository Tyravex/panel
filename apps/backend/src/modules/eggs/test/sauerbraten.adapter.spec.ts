import raw from './fixtures/catalog-v2/sauerbraten.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed Cube 2 Sauerbraten', () => {
  const recipe = nativeArchiveRecipe('tyravex.sauerbraten.vanilla')!;
  it('pins the official native artifact and allocated UDP pair', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual([
      'udp',
      'udp',
    ]);
    expect(recipe.artifact.bytes).toBe(985823440);
    expect(recipe.consoleInput).toBeUndefined();
    expect(nativeArchiveEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex Sauerbraten',
      MAX_PLAYERS: '8',
      LAN_ONLY: 'true',
      ADMIN_PASSWORD: '',
    });
  });
  it('rejects altered artifacts and managed allocation', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.artifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) =>
        Object.assign(v.lifecycle.start, { args: ['-psecret'] }),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      { SERVER_NAME: 'x;y' },
      { SERVER_NAME: 'x$z' },
      { SERVER_NAME: 'x[z]' },
      { SERVER_NAME: 'x(z)' },
      { SERVER_NAME: 'x^z' },
      { SERVER_NAME: 'bad\u2028name' },
      { ADMIN_PASSWORD: 'short' },
      { PORT: '1' },
      { MAX_PLAYERS: '17' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
});
