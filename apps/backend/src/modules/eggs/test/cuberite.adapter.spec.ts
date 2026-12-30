import raw from './fixtures/catalog-v2/cuberite.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
describe('Cuberite reviewed native build', () => {
  it('imports one fixed Linux build and a panel-owned TCP game port', () => {
    const egg = adaptRepositoryEgg(raw);
    const recipe = nativeArchiveRecipe('tyravex.cuberite.vanilla')!;
    expect(egg.catalog?.install.mode).toBe('native-archive');
    expect(recipe.artifact.format).toBe('tar.gz');
    expect(recipe.artifact.url).toContain('/445/artifact/');
    expect(egg.network?.ports).toEqual([
      expect.objectContaining({ protocol: 'tcp', purpose: 'game' }),
    ]);
    expect(egg.network?.portMapping).toBe('identity');
  });
  it('rejects mutable downloads and owner-supplied network options', () => {
    const invalid = structuredClone(raw);
    invalid.provisioning.artifact.url =
      'https://builds.cuberite.org/job/linux-x86_64/lastSuccessfulBuild/artifact/Cuberite.tar.gz';
    expect(() => adaptRepositoryEgg(invalid)).toThrow(
      'GAME_RECIPE_UNSUPPORTED',
    );
    const recipe = nativeArchiveRecipe('tyravex.cuberite.vanilla')!;
    const invalidEnvironment: Record<string, string>[] = [
      { PORT: '1' },
      { MAX_PLAYERS: '101' },
      { SERVER_NAME: 'name\nPorts=1' },
    ];
    for (const values of invalidEnvironment)
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
