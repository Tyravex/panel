import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  buildInstallCatalog,
  validateCatalogOptions,
} from '../catalog/egg-catalog-options';
import rust from './fixtures/catalog-v2/rust.json';
import { workspacePermissions } from '../../services/access/workspace-access.policy';
import { validateWorkspaceRequest } from '../../services/workspace/workspace-contract';

describe('Compiled Rust profiles and destructive request permissions', () => {
  it('keeps both profiles on one fixed installer and runtime contract', () => {
    const manifest = adaptRepositoryEgg(rust);
    const standard = buildInstallCatalog(manifest, { profileId: 'standard' });
    const automated = buildInstallCatalog(manifest, { profileId: 'auto-wipe' });
    expect(standard?.install).toEqual({
      mode: 'steamcmd',
      packageManager: 'none',
    });
    expect(automated?.startup).toEqual(standard?.startup);
    expect(automated?.profileId).toBe('auto-wipe');
    expect(manifest.catalog?.profiles[1].automation).toBe('rust-wipe');
    expect(() =>
      buildInstallCatalog(manifest, { profileId: 'staging' }),
    ).toThrow('Unknown Egg profile');
  });
  it('rejects catalog executable overrides and unreviewed automation', () => {
    for (const field of ['command', 'startup', 'enabled']) {
      const bad = structuredClone(rust);
      Object.assign(bad.profiles[1], { [field]: 'untrusted' });
      expect(() => adaptRepositoryEgg(bad)).toThrow('GAME_RECIPE_UNSUPPORTED');
    }
    const manifest = adaptRepositoryEgg(rust);
    manifest.catalog!.profiles[1].startup.entrypoint = 'another-binary';
    expect(() => validateCatalogOptions(manifest.catalog)).toThrow(
      'Invalid compiled game profiles',
    );
  });
  it('requires explicit fixed scope and the combined destructive privileges', () => {
    expect(() =>
      validateWorkspaceRequest('rust.wipe', { path: 'map', force: true }),
    ).not.toThrow();
    for (const args of [
      { path: 'map' },
      { path: '../', force: true },
      { path: 'map', force: true, command: 'quit' },
    ])
      expect(() => validateWorkspaceRequest('rust.wipe', args)).toThrow(
        'RUST_WIPE_SCOPE_INVALID',
      );
    expect(workspacePermissions('rust.wipe')).toEqual(
      expect.arrayContaining([
        'service:schedules:manage',
        'service:files:write',
        'service:files:secrets',
        'service:backups:create',
        'service:power:stop',
      ]),
    );
  });
});
