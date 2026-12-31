import raw from './fixtures/catalog-v2/quake-live.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native Quake Live recipe', () => {
  const recipe = steamGameRecipe('tyravex.quakelive.vanilla')!;
  it('adapts the reviewed native server and managed UDP', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports).toMatchObject([
      { name: 'game', protocol: 'udp', containerPort: 27960 },
    ]);
    expect(recipe.configuration).toBe('quake-live');
    expect(recipe.terminal).toBe(true);
    expect(steamGameEnvironment(recipe, {})).toEqual({
      STARTUP_MAP: 'campgrounds',
      FACTORY: 'ffa',
      MAX_PLAYERS: '16',
      SERVER_TYPE: '1',
    });
  });
  it('rejects arbitrary maps, programs, ports and unsupported factories', () => {
    for (const values of [
      { STARTUP_MAP: '../map' },
      { FACTORY: 'ffa;quit' },
      { MAX_PLAYERS: '33' },
      { PORT: '1' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
