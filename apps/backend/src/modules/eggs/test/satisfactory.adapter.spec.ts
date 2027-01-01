import raw from './fixtures/catalog-v2/satisfactory.json';
import {
  steamGameRecipe,
  steamGameEnvironment,
  steamGameNetwork,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Satisfactory native ownership contract', () => {
  const recipe = steamGameRecipe('tyravex.satisfactory.vanilla')!;
  it('adapts the closed native runtime and shared TCP/UDP allocation', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest).toBeDefined();
    expect(recipe.appId).toBe(1690800);
    expect(
      steamGameNetwork(recipe).ports.map((p) => [p.protocol, p.hostOffset]),
    ).toEqual([
      ['udp', 0],
      ['tcp', 0],
      ['tcp', 1],
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGTERM');
    expect(recipe.args.join(' ')).not.toMatch(
      /\{\{env:(JOIN_PASSWORD|ADMIN_PASSWORD)/,
    );
  });
  it('requires a separate administrator secret and rejects ambiguous configuration', () => {
    const admin = { ADMIN_PASSWORD: 'IsolatedAdmin12345' };
    expect(() => steamGameEnvironment(recipe, admin)).not.toThrow();
    expect(() => steamGameEnvironment(recipe, {})).toThrow();
    const invalidValues: Record<string, string>[] = [
      { SERVER_NAME: 'Name ' },
      { JOIN_PASSWORD: 'not=safe123456' },
      { MAX_PLAYERS: '5' },
      { ADMIN_PASSWORD: 'short' },
      { STARTING_LOCATION: 'unknown' },
      { WORLD_NAME: '../world' },
      { JOIN_PASSWORD: admin.ADMIN_PASSWORD },
    ];
    for (const values of invalidValues)
      expect(() =>
        steamGameEnvironment(recipe, { ...admin, ...values }),
      ).toThrow();
  });
  it('rejects executable, application, network and secret-type substitutions', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => v.lifecycle.start.args.push('-ExecCmds=quit'),
      (v: typeof raw) => v.network.ports[2].containerPort++,
      (v: typeof raw) =>
        (v.variables.find((x) => x.name === 'ADMIN_PASSWORD')!.type = 'string'),
    ]) {
      const value = structuredClone(raw);
      change(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
});
