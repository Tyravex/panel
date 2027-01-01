import raw from './fixtures/catalog-v2/neverwinter-nights-ee.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveEnvironment,
  nativeArchiveNetwork,
} from '@shared/types';
describe('NWN native environment and checkpoints', () => {
  const recipe = nativeArchiveRecipe('tyravex.neverwinter.nights.enhanced')!;
  it('retains the official immutable distribution and one assigned gameplay UDP', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.stopCommand).toBe('quit');
    expect(recipe.consoleInput).toBe(true);
  });
  it('rejects native string/path/port injection', () => {
    const invalid: Record<string, string>[] = [
      { MODULE_NAME: '../world' },
      { MODULE_NAME: 'x.mod' },
      { SERVER_NAME: 'hello;quit' },
      { JOIN_PASSWORD: 'short' },
      { DM_PASSWORD: 'hello\nquit' },
      { MAX_PLAYERS: '65' },
      { AUTOSAVE_MINUTES: '0' },
      { PORT: '1234' },
    ];
    for (const values of invalid)
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
  it('rejects artifact, port, executable and stop substitutions', () => {
    for (const change of [
      (v: typeof raw) => {
        v.provisioning.artifact.url = 'https://example.com/other.zip';
      },
      (v: typeof raw) => {
        v.network.ports[0].containerPort = 1234;
      },
      (v: typeof raw) => {
        v.lifecycle.start.executable = 'sh';
      },
      (v: typeof raw) => {
        v.provisioning.stopCommand = 'kill';
      },
    ]) {
      const value = structuredClone(raw);
      change(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
});
