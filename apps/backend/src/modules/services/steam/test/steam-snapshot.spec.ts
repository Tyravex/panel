import raw from '@/modules/eggs/test/fixtures/catalog-v2/valheim.json';
import { adaptRepositoryEgg } from '@/modules/eggs/catalog/egg-repository.adapter';
import { createServiceInstallSnapshotV2 } from '@/modules/jobs/service-install-snapshot';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
describe('Valheim installation snapshot', () => {
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  beforeAll(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'a'.repeat(64);
  });
  afterAll(() => {
    if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
  });
  it('installs without Git or uploaded files and never embeds the password in a job', () => {
    const manifest = adaptRepositoryEgg(raw);
    const service = {
      id: 'service',
      nodeId: 'node',
      memoryMb: 4096,
      cpuPercent: 100,
      diskMb: 10240,
      eggConfiguration: {
        sourceType: 'FILES',
        profileId: null,
        runtimeVersion: null,
        environmentEncrypted: encryptServiceEnvironment('service', {
          VALHEIM_NAME: 'Friends',
          VALHEIM_WORLD: 'world_1',
          VALHEIM_PASSWORD: 'private-test-password',
        }),
        projectRepositoryUrl: null,
        projectRef: null,
        projectCommit: null,
        projectSubdirectory: null,
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      service,
      { id: 'egg', key: manifest.id, version: manifest.version },
      manifest,
      { kind: 'steam', appId: 896660, subdirectory: '.', hostPort: 2456 },
    );
    expect(snapshot.project).toEqual({
      kind: 'steam',
      appId: 896660,
      subdirectory: '.',
      hostPort: 2456,
    });
    expect(JSON.stringify(snapshot)).not.toContain('private-test-password');
  });
});
