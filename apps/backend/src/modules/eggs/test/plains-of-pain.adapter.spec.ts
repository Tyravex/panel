import raw from './fixtures/catalog-v2/plains-of-pain.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('Plains of Pain native contract', () => {
  const recipe = steamGameRecipe('tyravex.plainsofpain.vanilla')!;
  it('adapts private JSON settings, retained world selection and allocated game/query UDP', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe('steamcmd');
    expect(recipe.appId).toBe(2227360);
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['udp', 1],
    ]);
    expect(
      steamGameEnvironment(recipe, {
        WORLD_ID: '2147483647',
        WORLD_SEED: '0',
        WORLD_SIZE: '51',
        DIFFICULTY: '4',
      }).WORLD_ID,
    ).toBe('2147483647');
    expect(recipe.memoryMb).toBe(3072);
    expect(recipe.consoleInput).toBe(false);
  });
  it('rejects unsafe settings and substitutions of native app, ports, branch and executable flags', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { WORLD_ID: '0' },
      { WORLD_ID: '2147483648' },
      { WORLD_SEED: '-1' },
      { WORLD_SEED: '2147483648' },
      { WORLD_SIZE: '12' },
      { DIFFICULTY: '5' },
      { BRANCH: 'other' },
      { PORT: '32650' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument', 'branch']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 1512690;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32650;
      else if (kind === 'branch') copy.provisioning.branch = 'other';
      else copy.lifecycle.start.args.push('-cc');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
