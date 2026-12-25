import raw from '../../test/fixtures/catalog-v2/valheim.json';
import { adaptRepositoryEgg } from '../egg-repository.adapter';
import { VALHEIM_RUNTIME_IMAGE } from '@shared/types';

describe('Valheim SteamCMD recipe', () => {
  it('normalizes the supported recipe without losing artwork, secrets or its execution mode', () => {
    const egg = adaptRepositoryEgg(raw);
    expect(egg.catalog?.install.mode).toBe('steamcmd');
    expect(egg.runtime.image).toBe(VALHEIM_RUNTIME_IMAGE);
    expect(egg.resources).toEqual({
      memoryMb: 4096,
      cpuPercent: 100,
      diskMb: 10240,
    });
    expect(egg.artwork).toEqual(raw.artwork);
    expect(
      egg.variables?.find((variable) => variable.name === 'VALHEIM_PASSWORD'),
    ).toEqual({ name: 'VALHEIM_PASSWORD', required: true, secret: true });
  });
  it.each([
    { appId: 123 },
    { login: 'account' },
    { branch: 'beta' },
    { platform: 'windows' },
  ])('rejects unsupported provisioning %j', (overrides) => {
    const invalid = structuredClone(raw);
    Object.assign(invalid.provisioning, overrides);
    expect(() => adaptRepositoryEgg(invalid)).toThrow();
  });
  it('rejects arbitrary commands in a supported-looking Steam Egg', () => {
    const invalid = structuredClone(raw);
    invalid.lifecycle.start.executable = 'sh';
    expect(() => adaptRepositoryEgg(invalid)).toThrow();
  });
});
