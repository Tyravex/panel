import repositoryEgg from '../../eggs/test/fixtures/catalog-v1/discord-nodejs.json';
import { adaptRepositoryEgg } from '../../eggs/catalog/egg-repository.adapter';
import { createServiceInstallSnapshotV2 } from '../service-install-snapshot';
import { encryptServiceEnvironment } from '@/modules/services/configuration/service-environment.crypto';
import { validateEggManifest } from '@/modules/eggs/egg-manifest.validator';
import { isServiceInstallPayloadV2 } from '@/modules/nodes/protocol/service-install-v2';
import { mapServiceInstallPayload } from '../service-install-payload.mapper';
import { filesDescriptor } from '@/modules/services/files/project-files.manifest';
import type { EggManifest } from '@shared/types';

describe('Git service installation contract v2', () => {
  const manifest = adaptRepositoryEgg(repositoryEgg);
  const previousKey = process.env.SERVICE_ENVIRONMENT_KEY;
  beforeAll(() => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
  });
  afterAll(() => {
    if (previousKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = previousKey;
  });
  const service = () => ({
    id: 'service-1',
    nodeId: 'node-1',
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 2048,
    eggConfiguration: {
      profileId: null,
      runtimeVersion: '22',
      projectRepositoryUrl: 'https://github.com/example/test-project.git',
      projectRef: 'main',
      projectCommit: 'a'.repeat(40),
      projectSubdirectory: 'app',
      environmentEncrypted: encryptServiceEnvironment('service-1', {
        DISCORD_TOKEN: 'private-token',
      }),
    },
  });
  it('normalizes a full database Egg row when preparing a Minecraft version change', () => {
    const minecraft: EggManifest = {
      ...manifest,
      id: 'tyravex.minecraft.java.vanilla',
      category: 'game_server',
      variables: [],
      catalog: {
        contractVersion: 2,
        workingDirectory: '/app',
        install: { mode: 'minecraft', packageManager: 'none' },
        startup: { mode: 'java-jar', entrypoint: 'server.jar' },
        profiles: [],
        versions: [{ version: '21', image: 'eclipse-temurin:21-jre' }],
        defaultVersion: '21',
        minecraft: { versions: { channels: ['release'], allowlist: [] } },
      },
    };
    const databaseEgg = {
      id: 'mc-egg',
      key: minecraft.id,
      version: minecraft.version,
      repositoryId: 'repo',
      manifest: minecraft,
      isEnabled: true,
      createdAt: new Date(),
    };
    const current = service();
    const configured = {
      ...current,
      memoryMb: 2048,
      eggConfiguration: {
        ...current.eggConfiguration,
        runtimeVersion: '21',
        sourceType: 'FILES',
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      configured,
      databaseEgg,
      minecraft,
      {
        kind: 'minecraft',
        subdirectory: '.',
        version: '1.21.4',
        url: `https://piston-data.mojang.com/v1/objects/${'c'.repeat(40)}/server.jar`,
        sha1: 'c'.repeat(40),
        bytes: 1024,
        javaMajor: 21,
        hostPort: 25565,
        eulaAccepted: true,
      },
    );
    expect(snapshot.egg).toEqual({
      id: 'mc-egg',
      key: minecraft.id,
      version: minecraft.version,
    });
    expect(
      isServiceInstallPayloadV2({
        ...snapshot,
        serviceId: configured.id,
        jobId: 'version-preview',
      }),
    ).toBe(true);
    expect(snapshot.project).toMatchObject({
      kind: 'minecraft',
      version: '1.21.4',
      hostPort: 25565,
    });
  });
  it('snapshots an empty files source for installation without Git or application files', () => {
    const base = service();
    const configured = {
      ...base,
      eggConfiguration: {
        ...base.eggConfiguration,
        sourceType: 'FILES',
        filesManifest: null,
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      configured,
      { id: 'egg-1', key: manifest.id, version: manifest.version },
      manifest,
    );
    expect(snapshot.project).toEqual(
      expect.objectContaining({ kind: 'files', fileCount: 0, totalBytes: 0 }),
    );
    expect(
      isServiceInstallPayloadV2({
        ...snapshot,
        serviceId: 'service-1',
        jobId: 'job-1',
      }),
    ).toBe(true);
  });
  it('snapshots uploaded files without requiring or retaining Git source fields', () => {
    const filesManifest = {
      revision: '12345678-1234-1234-1234-123456789abc',
      files: [
        { path: 'package.json', size: 20, sha256: 'a'.repeat(64) },
        { path: 'index.js', size: 10, sha256: 'b'.repeat(64) },
      ],
    };
    const base = service();
    const configured = {
      ...base,
      eggConfiguration: {
        ...base.eggConfiguration,
        sourceType: 'FILES',
        projectRepositoryUrl: null,
        projectRef: null,
        projectCommit: null,
        filesManifest,
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      configured,
      { id: 'egg-1', key: manifest.id, version: manifest.version },
      manifest,
    );
    expect(snapshot.project).toEqual(filesDescriptor(filesManifest));
    expect(JSON.stringify(snapshot)).not.toMatch(
      /repositoryUrl|package.json|private-token/,
    );
    expect(
      isServiceInstallPayloadV2({
        ...snapshot,
        serviceId: 'service-1',
        jobId: 'job-1',
      }),
    ).toBe(true);
  });
  it('snapshots the selected application variables instead of generic Egg variables', () => {
    const configured = service();
    configured.eggConfiguration.profileId = 'application' as never;
    configured.eggConfiguration.environmentEncrypted =
      encryptServiceEnvironment('service-1', { TOKEN: 'application-secret' });
    const applicationManifest = {
      ...manifest,
      catalog: {
        ...manifest.catalog!,
        profiles: [
          ...manifest.catalog!.profiles,
          {
            id: 'application',
            name: 'Application',
            startup: { mode: 'node-file' as const, entrypoint: 'index.js' },
            variables: [{ name: 'TOKEN', required: true, secret: true }],
          },
        ],
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      configured,
      { id: 'egg-1', key: manifest.id, version: manifest.version },
      applicationManifest,
    );
    expect(snapshot.variables).toEqual([{ key: 'TOKEN', required: true }]);
    expect(JSON.stringify(snapshot)).not.toContain('application-secret');
    expect(snapshot.catalog.startup).toEqual({
      mode: 'node-file',
      entrypoint: 'index.js',
    });
  });
  it('validates an adapted repository Egg and snapshots only non-secret configuration', () => {
    expect(validateEggManifest(manifest).key).toBe('tyravex.discord.nodejs');
    const snapshot = createServiceInstallSnapshotV2(
      service(),
      { id: 'egg-1', key: manifest.id, version: manifest.version },
      manifest,
    );
    expect(JSON.stringify(snapshot)).not.toMatch(
      /private-token|private-uri|environmentEncrypted/,
    );
    const payload = { ...snapshot, serviceId: 'service-1', jobId: 'job-1' };
    expect(isServiceInstallPayloadV2(payload)).toBe(true);
    expect(
      mapServiceInstallPayload(
        {
          type: 'INSTALL',
          id: 'job-1',
          serviceId: 'service-1',
          installConfig: snapshot,
        },
        'node-1',
      ),
    ).toEqual(payload);
    expect(
      isServiceInstallPayloadV2({
        ...payload,
        project: { ...snapshot.project, subdirectory: '../escape' },
      }),
    ).toBe(false);
    expect(isServiceInstallPayloadV2({ ...payload, ports: [8080] })).toBe(
      false,
    );
  });
  it('refuses missing variables and unpinned projects before queueing', () => {
    const missing = service();
    missing.eggConfiguration.environmentEncrypted = encryptServiceEnvironment(
      'service-1',
      {},
    );
    expect(() =>
      createServiceInstallSnapshotV2(
        missing,
        { id: 'egg-1', key: manifest.id, version: manifest.version },
        manifest,
      ),
    ).toThrow('REQUIRED_VARIABLES_MISSING');
    const unpinned = service();
    unpinned.eggConfiguration.projectCommit = '';
    expect(() =>
      createServiceInstallSnapshotV2(
        unpinned,
        { id: 'egg-1', key: manifest.id, version: manifest.version },
        manifest,
      ),
    ).toThrow('PUBLIC_GIT_PROJECT_REQUIRED');
  });
});
