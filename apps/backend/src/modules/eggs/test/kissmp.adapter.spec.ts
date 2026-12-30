import raw from './fixtures/catalog-v2/kissmp.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
describe('KissMP reviewed native ZIP', () => {
  it('imports the fixed artifact with one managed UDP identity and compiled init', () => {
    const egg = adaptRepositoryEgg(raw);
    const recipe = nativeArchiveRecipe('tyravex.kissmp.vanilla')!;
    expect(egg.catalog?.install.mode).toBe('native-archive');
    expect(egg.catalog?.startup.entrypoint).toBe('linux/kissmp-server');
    expect(egg.network?.portMapping).toBe('identity');
    expect(egg.network?.ports).toHaveLength(1);
    expect(recipe.init).toBe(true);
    expect(recipe.artifact.format).toBe('zip');
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
  });
  it('rejects remote artifact changes, unreviewed launch arguments and owner ports', () => {
    for (const mutate of [
      (v: typeof raw) =>
        (v.provisioning.artifact.url = 'https://example.test/latest.zip'),
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) =>
        (v.lifecycle.start.args as string[]).push('--unreviewed'),
    ]) {
      const invalid = structuredClone(raw);
      mutate(invalid);
      expect(() => adaptRepositoryEgg(invalid)).toThrow(
        'GAME_RECIPE_UNSUPPORTED',
      );
    }
    const recipe = nativeArchiveRecipe('tyravex.kissmp.vanilla')!;
    const invalidEnvironment: Record<string, string>[] = [
      { PORT: '1' },
      { MAX_PLAYERS: '33' },
      { LAN_ONLY: 'yes' },
    ];
    for (const values of invalidEnvironment)
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
  });
});
