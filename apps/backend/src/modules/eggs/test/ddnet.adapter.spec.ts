import raw from './fixtures/catalog-v2/ddnet.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { inferSystemEggTags } from '../catalog/egg-system-tags';

describe('DDNet official archive contract', () => {
  it('imports one native game with two artwork choices and no Steam requirement', () => {
    const egg = adaptRepositoryEgg(raw);
    expect(egg.catalog?.install.mode).toBe('native-archive');
    expect(egg.catalog?.startup.entrypoint).toBe(
      'DDNet-20.3-linux_x86_64/DDNet-Server',
    );
    expect(egg.network?.ports).toHaveLength(1);
    expect(egg.network?.portMapping).toBe('identity');
    expect(egg.artwork?.banners).toHaveLength(2);
    expect(
      inferSystemEggTags(egg.id, egg.name, egg).map((tag) => tag.id),
    ).not.toContain('system:steamcmd');
  });
  it('rejects artifact substitution or executable metadata from the catalog', () => {
    const invalid = structuredClone(raw);
    invalid.provisioning.artifact.url = 'https://ddnet.org/another-archive';
    expect(() => adaptRepositoryEgg(invalid)).toThrow(
      'GAME_RECIPE_UNSUPPORTED',
    );
  });
  it('validates choices and numeric limits while keeping RCON values as data', () => {
    const recipe = nativeArchiveRecipe('tyravex.ddnet.vanilla')!;
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
    const invalidValues: Record<string, string>[] = [
      { MAX_PLAYERS: '129' },
      { RCON_PASSWORD: 'x\nsv_port 1' },
      { LAN_ONLY: 'yes' },
    ];
    for (const values of invalidValues) {
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow(
        'NATIVE_GAME_CONFIGURATION_INVALID',
      );
    }
  });
});
