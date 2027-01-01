import raw from './fixtures/catalog-v2/longvinter.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggNetwork } from '../network/egg-network.validator';
describe('Longvinter native contract', () => {
  const recipe = steamGameRecipe('tyravex.longvinter.vanilla')!;
  it('adapts private joining configuration, all three modes and the assigned native UDP port', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(
      (result.variables ?? []).filter((v) => v.secret).map((v) => v.name),
    ).toEqual(['JOIN_PASSWORD']);
    const network = steamGameNetwork(recipe);
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    expect(network.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
    ]);
    for (const mode of ['pvp', 'pve', 'coop'])
      expect(
        steamGameEnvironment(recipe, { SERVER_MODE: mode }).SERVER_MODE,
      ).toBe(mode);
    expect(recipe.memoryMb).toBe(4096);
    expect(recipe.consoleInput).toBe(false);
  });
  it('rejects native substitutions, operator controls and invalid INI inputs', () => {
    for (const values of [
      { SERVER_NAME: 'bad\nname' },
      { JOIN_PASSWORD: 'not-safe-1234' },
      { MAX_PLAYERS: '17' },
      { ADMIN_EOS_ID: '1234' },
      { SERVER_MODE: 'other' },
      { PORT: '32590' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const kind of ['app', 'port', 'argument']) {
      const copy = structuredClone(raw);
      if (kind === 'app') copy.provisioning.appId = 3930080;
      else if (kind === 'port') copy.network.ports[0].containerPort = 32590;
      else copy.lifecycle.start.args.push('-ExecCmds=quit');
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
