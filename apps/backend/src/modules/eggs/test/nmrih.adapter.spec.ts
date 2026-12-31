import raw from './fixtures/catalog-v2/no-more-room-in-hell.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native NMRiH recipe', () => {
  const recipe = steamGameRecipe('tyravex.nmrih.vanilla')!;
  it('adapts the reviewed native server and managed UDP', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports).toMatchObject([
      { name: 'game', protocol: 'udp', containerPort: 27015 },
    ]);
    expect(recipe.terminal).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(steamGameEnvironment(recipe, {})).toEqual({
      STARTUP_MAP: 'nmo_broadway',
      MAX_PLAYERS: '8',
      LAN_ONLY: '1',
    });
  });
  it('rejects arbitrary maps, programs, ports and owner input', () => {
    for (const values of [
      { STARTUP_MAP: '../map' },
      { STARTUP_MAP: 'nmo_broadway;quit' },
      { MAX_PLAYERS: '9' },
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
