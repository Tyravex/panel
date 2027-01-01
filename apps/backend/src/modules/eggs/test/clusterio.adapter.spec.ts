import raw from './fixtures/catalog-v2/clusterio.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('Clusterio standalone runtime', () => {
  const recipe = nativeArchiveRecipe('tyravex.clusterio.standalone')!;
  it('retains the pinned Node and Factorio identities and adjacent TCP web allocation', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog!.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.supportArtifact!.sha256).toBe(
      '5f207455970c4cfb9eee40c258c08122c7544a2b1f2bcf9d02bb94d901c33cbb',
    );
  });
  it('rejects port, command, executable and artifact substitutions', () => {
    for (const modify of [
      (v: typeof raw) => {
        v.network.ports[1].containerPort = 1234;
      },
      (v: typeof raw) => {
        v.provisioning.supportArtifact.url = 'https://example.com/other.tar.xz';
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
  it('requires explicit online Factorio authentication and rejects unreviewed host options', () => {
    const invalid: Record<string, string>[] = [
      { LAN_ONLY: 'false' },
      { PORT: '1234' },
      { NODE_OPTIONS: '--inspect' },
      { SERVER_NAME: 'a;quit' },
      { MAX_PLAYERS: '129' },
    ];
    for (const v of invalid)
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
  });
});
