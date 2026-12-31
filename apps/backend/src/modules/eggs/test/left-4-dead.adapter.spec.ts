import raw from './fixtures/catalog-v2/left-4-dead.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native Left 4 Dead recipe', () => {
  const recipe = steamGameRecipe('tyravex.left4dead.vanilla')!;
  it('adapts the reviewed native Co-op server and managed UDP', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports).toMatchObject([
      { name: 'game', protocol: 'udp', containerPort: 27015 },
    ]);
    expect(recipe.terminal).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(steamGameEnvironment(recipe, {})).toEqual({
      STARTUP_MAP: 'l4d_hospital01_apartment',
      LAN_ONLY: '1',
    });
  });
  it('rejects unreviewed modes, maps, programs and ports', () => {
    for (const values of [
      { GAME_MODE: 'versus' },
      { STARTUP_MAP: '../map' },
      { MAX_PLAYERS: '99' },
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
