import raw from './fixtures/catalog-v2/nzp.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('NZ:P reviewed native contract', () => {
  const recipe = nativeArchiveRecipe('tyravex.nzp.server')!;
  it('pins its artifact, UDP allocation, console and graceful stop', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(recipe.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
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
      const value = JSON.parse(JSON.stringify(raw)) as typeof raw;
      modify(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
  it('rejects injected names, paths, unknown limits and allocations', () => {
    expect(nativeArchiveEnvironment(recipe, {}).MAP_NAME).toBe('ndu');
    for (const v of [
      { PORT: '1234' },
      { LD_LIBRARY_PATH: '/tmp' },
      { MAX_PLAYERS: '5' },
      { SKILL: '4' },
      { MAP_NAME: '../outside' },
      { MAP_NAME: 'ndu;quit' },
      { SERVER_NAME: 'a";quit' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
