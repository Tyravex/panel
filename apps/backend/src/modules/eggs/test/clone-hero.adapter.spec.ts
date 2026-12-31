import raw from './fixtures/catalog-v2/clone-hero.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed Clone Hero standalone server', () => {
  const recipe = nativeArchiveRecipe('tyravex.clonehero.vanilla')!;
  it('adapts the fixed standalone server and single UDP listener without operator stdin', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('native-archive');
    expect(result.network?.ports.map((p) => p.protocol)).toEqual(['udp']);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.args).not.toContain('--defaults');
    expect(recipe.args).toContain('--instanceCount');
    expect(nativeArchiveEnvironment(recipe, {})).toMatchObject({
      MAX_PLAYERS: '4',
      MAX_SPECTATORS: '4',
    });
  });
  it('rejects altered artifacts, allocation, executable and unsupported environment', () => {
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
      { SERVER_NAME: ' ' },
      { MAX_PLAYERS: '5' },
      { MAX_SPECTATORS: '5' },
      { PORT: '1' },
      { SERVER_PASSWORD: 'not-supported' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
});
