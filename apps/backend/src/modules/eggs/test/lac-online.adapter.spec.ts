import raw from './fixtures/catalog-v2/lac-online.json';
import { nativeArchiveRecipe, nativeArchiveEnvironment } from '@shared/types';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
describe('LAC native server contract', () => {
  const recipe = nativeArchiveRecipe('tyravex.lac.online')!;
  it('adapts the fixed native artifact, assigned UDP and private credential fields', () => {
    const result = adaptRepositoryEgg(raw);
    expect(result.catalog?.install.mode).toBe('native-archive');
    expect(
      (result.variables ?? []).filter((v) => v.secret).map((v) => v.name),
    ).toEqual(['ADMIN_CODE', 'JOIN_PASSWORD', 'RP_PASSWORD']);
    expect(recipe.ports).toEqual([
      {
        name: 'game',
        protocol: 'udp',
        containerPort: 7777,
        hostOffset: 0,
        purpose: 'game',
      },
    ]);
    expect(recipe.consoleInput).toBe(false);
    expect(recipe.stopSignal).toBe('SIGINT');
    expect(nativeArchiveEnvironment(recipe, {}).STARTUP_MAP).toBe(
      'TrainFacility',
    );
  });
  it('rejects credential injection, unknown ports and artifact/executable substitution', () => {
    for (const values of [
      { ADMIN_CODE: '123' },
      { ADMIN_CODE: '123456789012\n2' },
      { JOIN_PASSWORD: 'none' },
      { RP_PASSWORD: 'short' },
      { RP_USERNAME: 'HOST/other' },
      { STARTUP_MAP: '../City' },
      { MAX_PLAYERS: '17' },
      { ADVERTISE_ONLINE: 'yes' },
      { PORT: '32580' },
    ] as Record<string, string>[])
      expect(() => nativeArchiveEnvironment(recipe, values)).toThrow();
    for (const kind of ['url', 'digest', 'executable', 'port']) {
      const copy = structuredClone(raw);
      if (kind === 'url')
        copy.provisioning.artifact.url = 'https://invalid.example/server.zip';
      else if (kind === 'digest')
        copy.provisioning.artifact.sha256 = '0'.repeat(64);
      else if (kind === 'executable') copy.lifecycle.start.executable = 'other';
      else copy.network.ports[0].containerPort = 32580;
      expect(() => adaptRepositoryEgg(copy)).toThrow();
    }
  });
});
