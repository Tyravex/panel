import raw from './fixtures/catalog-v2/soldat.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('Soldat reviewed native contract', () => {
  const recipe = nativeArchiveRecipe('tyravex.soldat.server')!;
  it('pins real game/admin/file allocations and output-only console', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGTERM');
    expect(recipe.ports.map((p) => [p.protocol, p.hostOffset])).toEqual([
      ['udp', 0],
      ['tcp', 0],
      ['tcp', 10],
    ]);
  });
  it('rejects artifact, network, shutdown and entrypoint substitutions', () => {
    for (const modify of [
      (v: typeof raw) => {
        v.network.ports[2].protocol = 'udp';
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
  it('requires private credentials and rejects injection and unknown allocation values', () => {
    expect(
      nativeArchiveEnvironment(recipe, {
        ADMIN_PASSWORD: 'isolated-admin-password',
      }).GAME_MODE,
    ).toBe('3');
    for (const v of [
      {},
      { ADMIN_PASSWORD: 'short' },
      { ADMIN_PASSWORD: 'isolated-admin-password', PORT: '1234' },
      { ADMIN_PASSWORD: 'isolated-admin-password', MAX_PLAYERS: '33' },
      { ADMIN_PASSWORD: 'isolated-admin-password', GAME_MODE: '7' },
      { ADMIN_PASSWORD: 'isolated-admin-password', SERVER_NAME: 'a";quit' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
