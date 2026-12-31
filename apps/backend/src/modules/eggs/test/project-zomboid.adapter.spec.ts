import raw from './fixtures/catalog-v2/project-zomboid.json';
import { steamGameRecipe, steamGameEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('Native Project Zomboid contract', () => {
  const recipe = steamGameRecipe('tyravex.projectzomboid.vanilla')!;
  it('adapts bundled Java, both allocated UDP ports and private administrator credentials', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('steamcmd');
    expect(result.network?.ports).toHaveLength(2);
    expect(
      result.variables?.find((v) => v.name === 'ADMIN_PASSWORD')?.secret,
    ).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(recipe.memoryMb).toBe(4096);
    expect(
      steamGameEnvironment(recipe, {
        ADMIN_PASSWORD: 'isolated-dummy-password',
      }),
    ).toMatchObject({
      WORLD_NAME: 'Tyravex',
      MAX_PLAYERS: '8',
      PUBLIC: 'false',
    });
  });
  it('rejects missing credentials, world paths, changed ports, branch and executable', () => {
    for (const values of [
      {},
      { ADMIN_PASSWORD: 'short' },
      { ADMIN_PASSWORD: 'long-password', WORLD_NAME: '../world' },
      { ADMIN_PASSWORD: 'long-password', PORT: '1' },
    ] as Record<string, string>[])
      expect(() => steamGameEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => v.provisioning.appId++,
      (v: typeof raw) => (v.network.ports[0].containerPort = 1),
      (v: typeof raw) => (v.provisioning.branch = 'unstable'),
      (v: typeof raw) => (v.lifecycle.start.executable = 'sh'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
