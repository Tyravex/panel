import raw from './fixtures/catalog-v2/renown.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('Renown native contract', () => {
  const recipe = steamGameRecipe('tyravex.renown.vanilla')!;
  it('adapts private credentials, owner save selection and exactly two allocated UDP ports', () => {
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
    ]);
    expect(
      steamGameEnvironment(recipe, { SAVE_NAME: 'Owner_World' }).SAVE_NAME,
    ).toBe('Owner_World');
    expect(recipe.memoryMb).toBe(8192);
    expect(recipe.consoleInput).toBe(false);
  });
  it('rejects native substitutions, reserved save metadata and launch flags', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { MAX_TICK_RATE: '61' },
      { ADMIN_PASSWORD: 'short' },
      { SAVE_NAME: '../map' },
      { SAVE_NAME: 'AdminWhitelist' },
      { SAVE_NAME: 'PlayerTokens' },
      { SAVE_NAME: 'SaveGameMetaData' },
      { SAVE_NAME: 'PlayerFactionSaves' },
      { PORT: '32620' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 3930080;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32620;
      else copy.lifecycle.start.args.push('-ExecCmds=quit');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
