import raw from './fixtures/catalog-v2/assetto-server.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('AssettoServer managed runtime', () => {
  const recipe = nativeArchiveRecipe('tyravex.assetto.server')!;
  it('pins source, data-only startup and identity TCP/UDP/HTTP allocation', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGINT');
    expect(recipe.artifact.sha256).toBe(
      'db8b8acc55042609551779527365fdbbed2a8e10bffde317b9a232f96f0c049b',
    );
    expect(recipe.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['tcp', 0],
      ['udp', 0],
      ['tcp', 1],
    ]);
  });
  it('rejects artifact, network, shutdown and entrypoint substitutions', () => {
    for (const modify of [
      (v: typeof raw) => {
        v.network.ports[0].containerPort = 1234;
      },
      (v: typeof raw) => {
        v.provisioning.artifact.url = 'https://example.com/other.zip';
      },
      (v: typeof raw) => {
        v.lifecycle.start.executable = 'sh';
      },
      (v: typeof raw) => {
        v.provisioning.stopSignal = 'SIGKILL';
      },
    ]) {
      const value = structuredClone(raw);
      modify(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
  it('uses one Egg for Freeroam and AI and rejects host/network injections', () => {
    for (const ASSETTO_MODE of ['FREEROAM', 'AI'])
      expect(
        nativeArchiveEnvironment(recipe, { ASSETTO_MODE }).ASSETTO_MODE,
      ).toBe(ASSETTO_MODE);
    for (const v of [
      { PORT: '1234' },
      { LD_LIBRARY_PATH: '/tmp' },
      { MAX_PLAYERS: '65' },
      { ASSETTO_MODE: 'unknown' },
      { TRACK_NAME: '../outside' },
      { TRACK_LAYOUT: 'a/b' },
      { JOIN_PASSWORD: 'short' },
      { SERVER_NAME: 'a;quit' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
