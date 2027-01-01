import raw from './fixtures/catalog-v2/dmp.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('DarkMultiPlayer managed runtime', () => {
  const recipe = nativeArchiveRecipe('tyravex.kerbal.darkmultiplayer')!;
  it('pins server-only source, supported runtime and shared TCP/UDP allocation', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.dotnetMajor).toBe(10);
    expect(recipe.stopCommand).toBe('/shutdown');
    expect(recipe.artifact.sha256).toBe(
      '1a18462e794a088744257ad63f22e768628c5dac889e524cd24ffa00792d6db7',
    );
  });
  it('rejects artifact, port, shutdown and entrypoint substitutions', () => {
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
        v.provisioning.stopCommand = '/restart';
      },
    ]) {
      const value = structuredClone(raw);
      modify(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
  it('shares Sandbox, Science and Career without duplicate Eggs and rejects host options', () => {
    for (const GAME_MODE of ['SANDBOX', 'SCIENCE', 'CAREER'])
      expect(nativeArchiveEnvironment(recipe, { GAME_MODE }).GAME_MODE).toBe(
        GAME_MODE,
      );
    for (const v of [
      { PORT: '1234' },
      { DOTNET_ROOT: '/tmp' },
      { MAX_PLAYERS: '33' },
      { GAME_MODE: 'custom' },
      { SERVER_NAME: 'a;quit' },
      { DIFFICULTY: 'invalid' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
