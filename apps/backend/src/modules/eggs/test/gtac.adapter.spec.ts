import raw from './fixtures/catalog-v2/gtac.json';
import { nativeArchiveEnvironment, nativeArchiveRecipe } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed GTA Connected native installer', () => {
  const recipe = nativeArchiveRecipe('tyravex.gtac.vanilla')!;
  it('pins the vendor archive and allocates gameplay UDP plus HTTP TCP', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports.map((p) => p.protocol)).toEqual([
      'udp',
      'tcp',
    ]);
    expect(recipe.artifact.bytes).toBe(13446184);
    expect(recipe.args).toEqual([
      '-noinput',
      '-port',
      '{game}',
      '-httpport',
      '{game}',
      '-maxplayers',
      '{MAX_PLAYERS}',
    ]);
    expect(nativeArchiveEnvironment(recipe, {})).toMatchObject({
      GAME_TYPE: 'gta:iii',
      LAN_ONLY: 'true',
      MAX_PLAYERS: '32',
    });
  });
  it('rejects unsupported games, slot overflow and catalog networking overrides', () => {
    for (const values of [
      { GAME_TYPE: 'gta:v' },
      { MAX_PLAYERS: '128' },
      { PORT: '1234' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of [
      (v: typeof raw) => (v.provisioning.artifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => v.lifecycle.start.args.push('-rconport', '1'),
      (v: typeof raw) => (v.network.ports[0].containerPort = 1234),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
  });
});
