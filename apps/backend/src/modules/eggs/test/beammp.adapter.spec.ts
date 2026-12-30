import raw from './fixtures/catalog-v2/beammp.json';
import {
  nativeArchiveEnvironment,
  nativeArchiveNetwork,
  nativeArchiveRecipe,
} from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed BeamMP native installer', () => {
  const recipe = nativeArchiveRecipe('tyravex.beammp.vanilla')!;
  it('uses the pinned ELF64 recipe and the same allocated TCP/UDP number', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network).toEqual(nativeArchiveNetwork(recipe));
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual([
      'tcp',
      'udp',
    ]);
    expect(recipe.stopCommand).toBe('exit');
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.terminal).toBe(true);
    expect(manifest.variables?.find((v) => v.name === 'AUTH_KEY')?.secret).toBe(
      true,
    );
  });
  it('requires an owner key for public mode and validates values without exposing a stored key', () => {
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
    const invalid: Record<string, string>[] = [
      { LAN_ONLY: 'false' },
      { AUTH_KEY: 'bad' },
      { AUTH_KEY: 'key\n--port=1' },
      { MAX_CARS: '21' },
      { MAX_PLAYERS: '0' },
      { BEAMMP_PORT: '1234' },
    ];
    for (const values of invalid)
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
    expect(
      nativeArchiveEnvironment(recipe, {
        LAN_ONLY: 'false',
        AUTH_KEY: '12345678-1234-1234-1234-123456789abc',
      }).LAN_ONLY,
    ).toBe('false');
  });
  it('rejects catalog overrides of executable bytes, launch flags and shutdown behavior', () => {
    for (const change of [
      (v: typeof raw) => {
        v.provisioning.artifact.sha256 = '0'.repeat(64);
      },
      (v: typeof raw) => {
        v.lifecycle.start.args.push('--unreviewed');
      },
      (v: typeof raw) => {
        v.provisioning.stopCommand = 'kill';
      },
      (v: typeof raw) => {
        v.network.ports[0].containerPort = 1234;
      },
    ]) {
      const invalid = structuredClone(raw);
      change(invalid);
      expect(() => adaptRepositoryEgg(invalid)).toThrow(
        'GAME_RECIPE_UNSUPPORTED',
      );
    }
  });
});
