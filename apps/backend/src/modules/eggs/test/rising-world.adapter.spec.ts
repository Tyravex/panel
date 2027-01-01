import raw from './fixtures/catalog-v2/rising-world-unity.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('Rising World Unity native contract', () => {
  const recipe = steamGameRecipe('tyravex.risingworld.unity.vanilla')!;
  it('adapts private world selection and the adjacent lower HTTP query port', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe('steamcmd');
    expect(recipe.appId).toBe(339010);
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.primaryPortRange).toEqual({ minimum: 1025, maximum: 65535 });
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['tcp', 0],
      ['tcp', -1],
    ]);
    expect(
      steamGameEnvironment(recipe, {
        WORLD_NAME: 'My World',
        WORLD_SEED: '0',
        SERVER_MODE: 'pvp',
      }).WORLD_NAME,
    ).toBe('My World');
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGTERM');
  });
  it('rejects unsafe worlds, credentials and replacement provisioning', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '17' },
      { WORLD_NAME: '../world' },
      { WORLD_NAME: 'My World ' },
      { WORLD_NAME: ' My World' },
      { WORLD_SEED: '-1' },
      { WORLD_SEED: '2147483648' },
      { SERVER_MODE: 'other' },
      { BRANCH: 'legacy' },
      { PORT: '32670' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument', 'branch']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 1512690;
      else if (kind === 'port') copy.network.ports[2].containerPort = 4253;
      else if (kind === 'branch') copy.provisioning.branch = 'legacy';
      else copy.lifecycle.start.args.push('-cc');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
  it('requires explicit safe identity bounds for negative auxiliary offsets', () => {
    const changes: Array<(n: ReturnType<typeof steamGameNetwork>) => unknown> =
      [
        (n) => delete n.primaryPortRange,
        (n) => (n.primaryPortRange!.minimum = 1024),
        (n) => (n.ports[2].hostOffset = -17),
        (n) => (n.ports[0].hostOffset = -1),
        (n) => delete n.portMapping,
      ];
    for (const change of changes) {
      const network = structuredClone(steamGameNetwork(recipe));
      change(network);
      expect(() => validateEggNetwork(network, 'server')).toThrow();
    }
  });
});
