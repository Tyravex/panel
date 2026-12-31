import raw from './fixtures/catalog-v2/puck.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native Puck recipe', () => {
  const recipe = steamGameRecipe('tyravex.puck.vanilla')!;
  it('adapts the stock Linux server and shared TCP/UDP allocation', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports.map((p) => p.protocol)).toEqual([
      'udp',
      'tcp',
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGINT');
    expect(recipe.args).toContain('/app/.puck-no-music');
    expect(steamGameEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex Puck',
      MAX_PLAYERS: '12',
      PUBLIC: 'false',
    });
  });
  it('rejects changed startup, branch, ports and unsupported credentials', () => {
    for (const input of [
      { PORT: '1' },
      { SERVER_PASSWORD: 'not-supported' },
      { MAX_PLAYERS: '13' },
      { SERVER_NAME: ' ' },
      { SERVER_NAME: 'x\u001by' },
      { SERVER_NAME: 'x\u2028y' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, input)).toThrow(
        'STEAM_GAME_CONFIGURATION_INVALID',
      );
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => (v.provisioning.branch = 'pre-release'),
      (v: typeof raw) => (v.network.ports[1].containerPort = 1),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
