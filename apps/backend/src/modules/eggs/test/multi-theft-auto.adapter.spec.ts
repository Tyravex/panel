import raw from './fixtures/catalog-v2/multi-theft-auto.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { validateEggNetwork } from '../network/egg-network.validator';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed Multi Theft Auto', () => {
  const recipe = nativeArchiveRecipe('tyravex.multitheftauto.vanilla')!;
  it('adapts three pinned packages and the authoritative game/HTTP/ASE group', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('native-archive');
    expect(result.network?.ports.map((p) => p.protocol)).toEqual([
      'udp',
      'tcp',
      'udp',
    ]);
    expect(recipe.configurationArtifact?.bytes).toBe(11372);
    expect(recipe.stopCommand).toBe('shutdown');
    expect(nativeArchiveEnvironment(recipe, {})).toMatchObject({
      MAX_PLAYERS: '8',
      LAN_ONLY: 'true',
    });
  });
  it('rejects replaced support/configuration archives, allocation and executables', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.configurationArtifact.bytes++,
      (v: typeof raw) => v.provisioning.supportArtifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      { SERVER_NAME: ' ' },
      { MAX_PLAYERS: '33' },
      { PORT: '1' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
  it('requires a bounded identity range for wide offsets and rejects overflow', () => {
    const network = adaptRepositoryEgg(raw).network!;
    expect(() => validateEggNetwork(network, 'server')).not.toThrow();
    for (const change of [
      (v: typeof network) => {
        delete v.primaryPortRange;
      },
      (v: typeof network) => {
        delete v.portMapping;
      },
      (v: typeof network) => {
        v.primaryPortRange!.maximum = 65413;
      },
      (v: typeof network) => {
        v.ports[2].hostOffset = 64512;
      },
    ]) {
      const bad = structuredClone(network);
      change(bad);
      expect(() => validateEggNetwork(bad, 'server')).toThrow(
        'INVALID_EGG_NETWORK',
      );
    }
  });
});
