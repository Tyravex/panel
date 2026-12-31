import raw from './fixtures/catalog-v2/insurgency-sandstorm.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native Sandstorm recipe', () => {
  const recipe = steamGameRecipe('tyravex.insurgency.sandstorm')!;
  it('adapts stock Linux Checkpoint with adjacent authoritative UDP ports', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports.map((p) => p.protocol)).toEqual([
      'udp',
      'udp',
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGTERM');
    expect(recipe.readyProbe).toBe('a2s');
    expect(steamGameEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex Sandstorm',
      MAX_PLAYERS: '8',
    });
  });
  it('rejects altered contracts and unreviewed credentials or player counts', () => {
    for (const input of [
      { PORT: '1' },
      { GSLT: 'not-supported' },
      { MAX_PLAYERS: '9' },
      { SERVER_NAME: ' ' },
      { SERVER_NAME: 'x\u001by' },
      { SERVER_NAME: 'x\u2028y' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, input)).toThrow(
        'STEAM_GAME_CONFIGURATION_INVALID',
      );
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => (v.provisioning.branch = 'beta'),
      (v: typeof raw) => (v.network.ports[1].containerPort = 1),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
