import { isServiceInstallPayloadV2 } from '../service-install-v2';
import { steamGameRecipe, VALHEIM_RUNTIME_IMAGE } from '@shared/types';

describe('vendor-limited game ports in the installation transport', () => {
  const recipe = steamGameRecipe('tyravex.dontstarvetogether.vanilla')!;
  const payload = {
    formatVersion: 2,
    serviceId: 'service-dst',
    jobId: 'job-dst',
    nodeId: 'node-test',
    egg: { id: 'egg-dst', key: recipe.eggKey, version: '1.0.0' },
    runtime: { image: VALHEIM_RUNTIME_IMAGE },
    resources: {
      memoryMb: recipe.memoryMb,
      cpuPercent: 100,
      diskMb: recipe.diskMb,
    },
    catalog: {
      runtimeVersion: null,
      profileId: null,
      workingDirectory: '/app',
      install: { mode: 'steamcmd', packageManager: 'none' },
      startup: { mode: 'steam-game', entrypoint: recipe.binary },
    },
    project: {
      kind: 'steam',
      appId: recipe.appId,
      hostPort: 10999,
      subdirectory: '.',
    },
    variables: [],
    diskPolicy: 'MONITORED_STOP',
  };
  it('accepts the reviewed allowed allocation', () => {
    expect(isServiceInstallPayloadV2(payload)).toBe(true);
  });
  it.each([10997, 11019, 32170, 65535])(
    'rejects incompatible primary port %i',
    (hostPort) => {
      expect(
        isServiceInstallPayloadV2({
          ...payload,
          project: { ...payload.project, hostPort },
        }),
      ).toBe(false);
    },
  );
});
