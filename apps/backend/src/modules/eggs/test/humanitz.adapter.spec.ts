import raw from './fixtures/catalog-v2/humanitz.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('HumanitZ native contract', () => {
  const recipe = steamGameRecipe('tyravex.humanitz.vanilla')!;
  it('adapts the reviewed Linux branch and PvE/PvP with private credentials and allocated UDP', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe('steamcmd');
    expect(recipe.installBranch).toBe('linuxbranch');
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['udp', 1],
    ]);
    expect(
      steamGameEnvironment(recipe, {
        SERVER_MODE: 'pvp',
        SAVE_NAME: 'Owner_World',
      }).SERVER_MODE,
    ).toBe('pvp');
    expect(recipe.memoryMb).toBe(6144);
    expect(recipe.consoleInput).toBe(false);
  });
  it('rejects branch substitutions, unsafe native strings, arbitrary ports and launch flags', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { MAX_TICK_RATE: '61' },
      { ADMIN_PASSWORD: 'short' },
      { SAVE_NAME: '../map' },
      { SERVER_MODE: 'invalid' },
      { BRANCH: 'public' },
      { PORT: '32630' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument', 'branch']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 1512690;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32630;
      else if (kind === 'branch') copy.provisioning.branch = 'public';
      else copy.lifecycle.start.args.push('-ExecCmds=quit');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
