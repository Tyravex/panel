import raw from './fixtures/catalog-v2/openrct2.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('OpenRCT2 immutable headless park adapter', () => {
  const recipe = nativeArchiveRecipe('tyravex.openrct2.vanilla')!;
  it('adapts a fixed source build with native stdin and save-before-quit', () => {
    expect(adaptRepositoryEgg(raw).catalog?.install.mode).toBe(
      'native-archive',
    );
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.stopCommand).toBeUndefined();
    expect(recipe.ports).toEqual([
      {
        name: 'game',
        protocol: 'tcp',
        containerPort: 11753,
        hostOffset: 0,
        purpose: 'game',
      },
    ]);
    expect(recipe.args.join(' ')).not.toContain('JOIN_PASSWORD');
    expect(recipe.args.join(' ')).not.toContain('--console');
  });
  it('rejects alternate executables, source checksums, ports and invalid secrets', () => {
    for (const values of [
      { MAX_PLAYERS: '17' },
      { JOIN_PASSWORD: 'short' },
      { PAUSE_EMPTY: 'yes' },
      { PARK_FILE: '../park' },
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
