import raw from './fixtures/catalog-v2/jc3mp.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('JC3MP stable native server adapter', () => {
  const recipe = steamGameRecipe('tyravex.justcause3.multiplayer')!;
  it('adapts a fixed anonymous Linux Steam installation with three identity ports', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe('steamcmd');
    expect(adaptRepositoryEgg(raw).variables).toContainEqual({
      name: 'JOIN_PASSWORD',
      required: false,
      secret: true,
    });
    expect(recipe.appId).toBe(619960);
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(recipe.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['udp', 1],
      ['tcp', 3],
    ]);
    expect(recipe.args).toEqual([]);
  });
  it('rejects alternate executable, application, ports and private configuration injection', () => {
    for (const values of [
      { MAX_PLAYERS: '33' },
      { JOIN_PASSWORD: 'short' },
      { SERVER_NAME: 'x\nx' },
      { ADVERTISE_ONLINE: 'yes' },
      { MAX_TICK_RATE: '61' },
      { PORT: '1235' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const change of ['appid', 'executable', 'port']) {
      const copy = structuredClone(raw);
      if (change === 'appid') copy.provisioning.appId = 1;
      else if (change === 'executable')
        copy.lifecycle.start.executable = 'other';
      else copy.network.ports[0].containerPort = 1234;
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
