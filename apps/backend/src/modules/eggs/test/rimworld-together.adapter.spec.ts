import raw from './fixtures/catalog-v2/rimworld-together.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Reviewed RimWorld Together', () => {
  const recipe = nativeArchiveRecipe('tyravex.rimworld.together')!;
  it('adapts the pinned Linux artifact, application console and private join password', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('native-archive');
    expect(result.network?.ports[0].protocol).toBe('tcp');
    expect(
      result.variables?.find((v) => v.name === 'JOIN_PASSWORD')?.secret,
    ).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(
      nativeArchiveEnvironment(recipe, {
        JOIN_PASSWORD: 'isolated-dummy-password',
      }),
    ).toMatchObject({ MAX_PLAYERS: '8' });
  });
  it('rejects altered artifacts, allocation, executable and missing bootstrap password', () => {
    for (const change of [
      (v: typeof raw) => v.provisioning.artifact.bytes++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    for (const values of [
      {},
      { JOIN_PASSWORD: 'short' },
      { JOIN_PASSWORD: 'isolated-dummy-password', MAX_PLAYERS: '33' },
      { JOIN_PASSWORD: 'isolated-dummy-password', PORT: '1' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
});
