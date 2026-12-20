import { adaptMinecraftProxyEgg } from '../minecraft-proxy-egg.adapter';
import { adaptRepositoryEgg } from '../egg-repository.adapter';
import { createServiceInstallSnapshotV2 } from '@/modules/jobs/service-install-snapshot';
import { isServiceInstallPayloadV2 } from '@/modules/nodes/protocol/service-install-v2';

describe('Proxy Egg to dispatch contract', () => {
  function fixture(engine = 'velocity') {
    return {
      schemaVersion: 2,
      metadata: {
        id: `tyravex.minecraft.proxy.${engine}`,
        name: 'Minecraft Proxy',
        version: '1.0.0',
        category: 'games',
      },
      runtime: {
        reference: 'docker.io/library/eclipse-temurin@sha256:' + 'a'.repeat(64),
        workingDirectory: '/app',
      },
      source: { kind: 'none' },
      network: {
        ports: [{ name: 'minecraft', protocol: 'tcp', containerPort: 25565 }],
      },
      storage: { mounts: [{ name: 'data', containerPath: '/data' }] },
      lifecycle: {
        start: { executable: 'java', args: ['-jar', '/data/server.jar'] },
      },
      variables: [],
      provisioning: { kind: 'minecraft-proxy', engine },
    };
  }
  it('produces a valid install snapshot with no Mojang EULA or file-upload requirement', () => {
    const manifest = adaptRepositoryEgg(fixture());
    const project = {
      kind: 'minecraft-proxy' as const,
      subdirectory: '.' as const,
      javaMajor: 25 as const,
      hostPort: 25580,
      artifact: {
        engine: 'velocity' as const,
        version: '3.5.1-615',
        url: `https://fill-data.papermc.io/v1/objects/${'a'.repeat(64)}/velocity.jar`,
        sha256: 'a'.repeat(64),
        bytes: 12,
      },
      proxy: {
        engine: 'velocity' as const,
        motd: 'Network',
        maxPlayers: 100,
        backends: [],
        fallback: [],
      },
    };
    const snapshot = createServiceInstallSnapshotV2(
      {
        id: 's1',
        nodeId: 'n1',
        memoryMb: 1024,
        cpuPercent: 100,
        diskMb: 2048,
        eggConfiguration: {
          sourceType: 'FILES',
          profileId: null,
          runtimeVersion: '25',
          environmentEncrypted: null,
          projectRepositoryUrl: null,
          projectRef: null,
          projectCommit: null,
          projectSubdirectory: null,
        },
      },
      { id: 'egg1', key: manifest.id, version: manifest.version },
      manifest,
      project,
    );
    const payload = { ...snapshot, serviceId: 's1', jobId: 'j1' };
    expect(isServiceInstallPayloadV2(payload)).toBe(true);
    expect(payload.project).not.toHaveProperty('eulaAccepted');
    expect(payload.project).not.toHaveProperty('repositoryUrl');
    expect(
      isServiceInstallPayloadV2({
        ...payload,
        project: { ...project, hostPort: 80 },
      }),
    ).toBe(false);
    expect(
      isServiceInstallPayloadV2({
        ...payload,
        project: {
          ...project,
          proxy: { ...project.proxy, engine: 'bungeecord' },
        },
      }),
    ).toBe(false);
  });
  it('rejects arbitrary proxy engines and installer commands', () => {
    expect(() => adaptMinecraftProxyEgg(fixture('waterfall'))).toThrow();
    const raw = fixture();
    raw.lifecycle.start.executable = 'sh';
    expect(() => adaptMinecraftProxyEgg(raw)).toThrow();
  });
});
