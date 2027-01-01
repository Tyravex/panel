import raw from './fixtures/catalog-v2/nuclear-option.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';

describe('Nuclear Option native contract', () => {
  const recipe = steamGameRecipe('tyravex.nuclearoption.vanilla')!;
  it('adapts the fixed public Linux recipe with private joining password and both assigned UDP ports', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(
      (result.variables ?? []).filter((v) => v.secret).map((v) => v.name),
    ).toEqual(['JOIN_PASSWORD']);
    expect(steamGameEnvironment(recipe, {})).toMatchObject({
      MAX_PLAYERS: '8',
      FPS_LIMIT: '30',
      ADVERTISE_ONLINE: 'false',
    });
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['udp', 1],
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGINT');
  });
  it('rejects native substitutions, unavailable ports, control names and unreviewed capacity', () => {
    for (const values of [
      { SERVER_NAME: ' ' },
      { SERVER_NAME: 'x\u2028y' },
      { JOIN_PASSWORD: 'short' },
      { MAX_PLAYERS: '17' },
      { FPS_LIMIT: '61' },
      { ADVERTISE_ONLINE: 'yes' },
      { PORT: '32580' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 1204170;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32580;
      else copy.lifecycle.start.args.push('-ServerRemoteCommands');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
