import raw from './fixtures/catalog-v2/mcgalaxy.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('MCGalaxy SQLite-only standalone adapter', () => {
  const recipe = nativeArchiveRecipe('tyravex.classicube.mcgalaxy')!;
  it('adapts the fixed .NET10 build with native stdin and saved shutdown', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe(
      'native-archive',
    );
    expect(recipe.dotnetMajor).toBe(10);
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.stopCommand).toBe('/shutdown 1');
    expect(recipe.ports).toEqual([
      {
        name: 'game',
        protocol: 'tcp',
        containerPort: 25565,
        hostOffset: 0,
        purpose: 'game',
      },
    ]);
    expect(recipe.args).toEqual([]);
  });
  it('rejects alternate executables, source checksums, ports and owner path injection', () => {
    for (const values of [
      { MAX_PLAYERS: '33' },
      { WORLD_NAME: '../park' },
      { SERVER_NAME: 'x#y' },
      { USE_WHITELIST: 'yes' },
      { LISTEN_PORT: '1235' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const change of ['digest', 'executable', 'port']) {
      const copy = structuredClone(raw);
      if (change === 'digest')
        copy.provisioning.artifact.sha256 = '0'.repeat(64);
      else if (change === 'executable')
        copy.lifecycle.start.executable = 'other';
      else copy.network.ports[0].containerPort = 1234;
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
