import raw from './fixtures/catalog-v2/cs2d.json';
import { nativeArchiveEnvironment, nativeArchiveRecipe } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';

describe('Reviewed CS2D native installer', () => {
  const recipe = nativeArchiveRecipe('tyravex.cs2d.vanilla')!;
  it('pins both independent packages and forces the allocated UDP port', () => {
    const manifest = adaptRepositoryEgg(raw);
    expect(manifest.catalog?.install.mode).toBe('native-archive');
    expect(manifest.network?.ports).toEqual([
      {
        name: 'game',
        protocol: 'udp',
        containerPort: 36963,
        hostOffset: 0,
        purpose: 'game',
      },
    ]);
    expect(recipe.supportArtifact?.bytes).toBe(29404443);
    expect(recipe.args).toEqual(['-port', '{game}']);
    expect(nativeArchiveEnvironment(recipe, {}).LAN_ONLY).toBe('true');
  });
  it('rejects configuration command injection and unsupported player limits', () => {
    for (const values of [
      { SERVER_NAME: 'name;sv_hostport 1' },
      { SERVER_NAME: 'name"' },
      { SERVER_NAME: 'name\tcommand' },
      { MAX_PLAYERS: '33' },
      { SERVER_PORT: '1234' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
  });
  it('rejects changed base assets, executables and ports from a repository', () => {
    for (const change of [
      (v: typeof raw) =>
        (v.provisioning.supportArtifact.sha256 = '0'.repeat(64)),
      (v: typeof raw) => (v.lifecycle.start.executable = 'CS2D'),
      (v: typeof raw) => (v.network.ports[0].protocol = 'tcp'),
    ]) {
      const bad = structuredClone(raw);
      change(bad);
      expect(() => adaptRepositoryEgg(bad)).toThrow();
    }
  });
});
