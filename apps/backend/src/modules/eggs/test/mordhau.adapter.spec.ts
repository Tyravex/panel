import raw from './fixtures/catalog-v2/mordhau.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('Mordhau native contract', () => {
  const recipe = steamGameRecipe('tyravex.mordhau.vanilla')!;
  it('adapts private credentials, stock startup maps and three allocated UDP ports', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(
      (result.variables ?? []).filter((v) => v.secret).map((v) => v.name),
    ).toEqual(['JOIN_PASSWORD', 'ADMIN_PASSWORD']);
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['udp', 1],
      ['udp', 2],
    ]);
    for (const map of ['FFA_ThePit', 'TDM_Camp', 'SKM_Grad'])
      expect(
        steamGameEnvironment(recipe, { STARTUP_MAP: map }).STARTUP_MAP,
      ).toBe(map);
    expect(recipe.memoryMb).toBe(4096);
    expect(recipe.consoleInput).toBe(false);
  });
  it('rejects native substitutions, operator controls and invalid private scalar inputs', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { MAX_TICK_RATE: '61' },
      { ADMIN_PASSWORD: 'short' },
      { STARTUP_MAP: '../map' },
      { PORT: '32610' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 3930080;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32610;
      else copy.lifecycle.start.args.push('-ExecCmds=quit');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
