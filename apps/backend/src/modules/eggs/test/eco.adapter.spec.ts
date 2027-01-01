import raw from './fixtures/catalog-v2/eco.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Eco native authentication and allocation contract', () => {
  const recipe = steamGameRecipe('tyravex.eco.vanilla')!;
  it('adapts only the compiled native recipe and reserves the actual port offsets', () => {
    expect(adaptRepositoryEgg(raw)).toBeDefined();
    expect(recipe.appId).toBe(739590);
    expect(recipe.stopSignal).toBe('SIGTERM');
    expect(recipe.consoleInput).toBe(false);
    expect(
      steamGameNetwork(recipe).ports.map((p) => [p.protocol, p.hostOffset]),
    ).toEqual([
      ['udp', 0],
      ['tcp', 1],
    ]);
    expect(recipe.args).toEqual(['-nogui']);
  });
  it('requires an owner token online and never falls back to offline', () => {
    expect(() => steamGameEnvironment(recipe, {})).toThrow();
    expect(() =>
      steamGameEnvironment(recipe, { LAN_ONLY: 'true' }),
    ).not.toThrow();
    expect(() =>
      steamGameEnvironment(recipe, { SLG_TOKEN: 'SyntheticEcoToken_1234' }),
    ).not.toThrow();
    const cases: Record<string, string>[] = [
      { LAN_ONLY: 'true', ADVERTISE_ONLINE: 'true' },
      { SLG_TOKEN: 'bad token' },
      { SERVER_NAME: 'Name ' },
      { WORLD_NAME: '../outside' },
      { MAX_PLAYERS: '33' },
    ];
    for (const item of cases)
      expect(() =>
        steamGameEnvironment(recipe, {
          SLG_TOKEN: 'SyntheticEcoToken_1234',
          ...item,
        }),
      ).toThrow();
  });
  it('rejects executable, application, network and token-type substitutions', () => {
    for (const change of [
      (value: typeof raw) => value.provisioning.appId++,
      (value: typeof raw) => value.lifecycle.start.args.push('-offline'),
      (value: typeof raw) => value.network.ports[1].containerPort++,
      (value: typeof raw) =>
        (value.variables.find((item) => item.name === 'SLG_TOKEN')!.type =
          'string'),
    ]) {
      const value = structuredClone(raw);
      change(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
});
