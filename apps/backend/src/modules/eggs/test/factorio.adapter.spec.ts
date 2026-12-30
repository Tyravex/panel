import raw from './fixtures/catalog-v2/factorio.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';

describe('Factorio reviewed native artifact', () => {
  it('imports the fixed headless artifact with an administrator-owned UDP identity', () => {
    const egg = adaptRepositoryEgg(raw);
    expect(egg.catalog?.install.mode).toBe('native-archive');
    expect(egg.catalog?.startup.entrypoint).toBe('factorio/bin/x64/factorio');
    expect(egg.network?.portMapping).toBe('identity');
    expect(egg.network?.ports).toHaveLength(1);
    expect(egg.resources).toMatchObject({ memoryMb: 2048, diskMb: 2048 });
  });
  it('keeps public registration opt-in and requires owner credentials', () => {
    const recipe = nativeArchiveRecipe('tyravex.factorio.vanilla')!;
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
    const invalid: Record<string, string>[] = [
      { LAN_ONLY: 'false' },
      { LAN_ONLY: 'false', FACTORIO_USERNAME: 'owner' },
      { MAX_PLAYERS: '129' },
      { FACTORIO_TOKEN: 'x\nport 1' },
    ];
    for (const values of invalid)
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
    expect(
      nativeArchiveEnvironment(recipe, {
        LAN_ONLY: 'false',
        FACTORIO_USERNAME: 'owner',
        FACTORIO_TOKEN: 'dummy',
      }).LAN_ONLY,
    ).toBe('false');
  });
  it('refuses substituted download URLs and world-replacing launch commands', () => {
    const invalid = structuredClone(raw);
    invalid.provisioning.artifact.url =
      'https://factorio.com/get-download/stable/headless/linux64';
    expect(() => adaptRepositoryEgg(invalid)).toThrow(
      'GAME_RECIPE_UNSUPPORTED',
    );
    const command = structuredClone(raw);
    command.lifecycle.start.args.push('--create', 'world.zip');
    expect(() => adaptRepositoryEgg(command)).toThrow(
      'GAME_RECIPE_UNSUPPORTED',
    );
  });
});
