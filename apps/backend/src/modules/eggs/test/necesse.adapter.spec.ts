import raw from './fixtures/catalog-v2/necesse.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed Necesse contract', () => {
  const recipe = steamGameRecipe('tyravex.necesse.vanilla')!;
  it('adapts bundled Java, managed UDP and the original banner gallery', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports).toMatchObject([
      { name: 'game', protocol: 'udp', containerPort: 14159 },
    ]);
    expect(recipe.stopCommand).toBe('stop');
    expect(recipe.consoleInput).toBe(true);
    expect(result.artwork?.banners).toHaveLength(3);
    expect(steamGameEnvironment(recipe, {})).toEqual({
      WORLD_NAME: 'Tyravex',
      MAX_PLAYERS: '8',
      PAUSE_WHEN_EMPTY: 'true',
    });
  });
  it('rejects altered launchers, unmanaged ports, world paths and arbitrary fields', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => v.lifecycle.start.args.push('-owner'),
      (v: typeof raw) => (v.provisioning.stopCommand = 'quit'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      { WORLD_NAME: '../world' },
      { WORLD_NAME: '-owner' },
      { MAX_PLAYERS: '33' },
      { PAUSE_WHEN_EMPTY: 'maybe' },
      { PORT: '1' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
  });
});
