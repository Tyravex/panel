import raw from './fixtures/catalog-v2/srb2.json';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  nativeArchiveRecipe,
  nativeArchiveNetwork,
  nativeArchiveEnvironment,
} from '@shared/types';
describe('SRB2 dedicated source contract', () => {
  const recipe = nativeArchiveRecipe('tyravex.srb2.server')!;
  it('selects embedded source, managed UDP and private console with normal quit', () => {
    expect(adaptRepositoryEgg(raw).network).toEqual(
      nativeArchiveNetwork(recipe),
    );
    expect(recipe.artifact.format).toBe('embedded-source');
    expect(recipe.consoleInput).toBe(true);
    expect(recipe.stopCommand).toBe('quit');
    expect(recipe.ports).toHaveLength(1);
  });
  it('rejects source, port and executable substitution', () => {
    for (const modify of [
      (v: typeof raw) => {
        v.provisioning.artifact.url = 'https://example.com/installer';
      },
      (v: typeof raw) => {
        v.network.ports[0].containerPort = 1234;
      },
      (v: typeof raw) => {
        v.lifecycle.start.executable = 'sh';
      },
    ]) {
      const value = structuredClone(raw);
      modify(value);
      expect(() => adaptRepositoryEgg(value)).toThrow();
    }
  });
  it('rejects injected text, paths, unknown limits and owner ports', () => {
    expect(nativeArchiveEnvironment(recipe, {}).MAP_NAME).toBe('map01');
    const invalidValues: Record<string, string>[] = [
      { PORT: '1234' },
      { LD_PRELOAD: '/tmp/x' },
      { MAX_PLAYERS: '33' },
      { MAP_NAME: '../x' },
      { MAP_NAME: 'map01;quit' },
      { SERVER_NAME: 'a";quit' },
    ];
    for (const v of invalidValues)
      expect(() => nativeArchiveEnvironment(recipe, v)).toThrow();
  });
});
