import raw from './fixtures/catalog-v2/openmp.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed open.mp server', () => {
  const recipe = nativeArchiveRecipe('tyravex.openmp.vanilla')!;
  it('pins the native archive and a single allocated UDP listener', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual(['udp']);
    expect(recipe.artifact.bytes).toBe(32109734);
    expect(recipe.memoryMb).toBe(256);
    expect(recipe.stopCommand).toBe('exit');
    expect(nativeArchiveEnvironment(recipe, {})).toEqual({
      SERVER_NAME: 'Tyravex open.mp',
      MAX_PLAYERS: '20',
      LAN_ONLY: 'true',
    });
  });
  it('rejects alternate allocations, installer bytes and shutdown commands', () => {
    for (const values of [
      { PORT: '1' },
      { MAX_PLAYERS: '0' },
      { MAX_PLAYERS: '101' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => v.provisioning.artifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => v.lifecycle.start.args.push('--unreviewed' as never),
      (v: typeof raw) => (v.provisioning.stopCommand = 'kill'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
