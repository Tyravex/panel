import { adaptRepositoryEgg } from '../egg-repository.adapter';
import { minecraftEggV2 } from './fixtures/minecraft-egg';
import { createServiceInstallSnapshotV2 } from '@/modules/jobs/service-install-snapshot';
import { isServiceInstallPayloadV2 } from '@/modules/nodes/protocol/service-install-v2';

describe('Minecraft engine Egg import and initial snapshots', () => {
  it.each(['paper', 'spigot', 'purpur', 'fabric', 'forge', 'neoforge'])(
    'imports the named %s installer with Java variants and shared artwork',
    (engine) => {
      const raw = {
        ...minecraftEggV2,
        metadata: {
          ...minecraftEggV2.metadata,
          id: 'tyravex.minecraft.java.' + engine,
        },
        provisioning: {
          kind: 'minecraft',
          engine,
          versions: { channels: ['release'], allowlist: [] },
        },
      };
      const egg = adaptRepositoryEgg(raw);
      expect(egg.catalog?.minecraft?.engine).toBe(engine);
      expect(egg.catalog?.versions.find((v) => v.version === '21')?.image).toBe(
        'eclipse-temurin:21-' +
          (['forge', 'neoforge', 'spigot'].includes(engine) ? 'jdk' : 'jre'),
      );
      expect(() =>
        adaptRepositoryEgg({
          ...raw,
          provisioning: { ...raw.provisioning, engine: 'shell' },
        }),
      ).toThrow();
      expect(() =>
        adaptRepositoryEgg({
          ...raw,
          metadata: { ...raw.metadata, id: 'tyravex.minecraft.java.vanilla' },
        }),
      ).toThrow();
    },
  );
  it('preserves a pinned loader in the transport payload and rejects substituted origins', () => {
    const raw = {
      ...minecraftEggV2,
      metadata: {
        ...minecraftEggV2.metadata,
        id: 'tyravex.minecraft.java.neoforge',
      },
      provisioning: {
        kind: 'minecraft',
        engine: 'neoforge',
        versions: { channels: ['release'], allowlist: [] },
      },
    };
    const egg = adaptRepositoryEgg(raw);
    const softwareArtifact = {
      engine: 'neoforge' as const,
      version: '21.1.10',
      gameVersion: '1.21.1',
      url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/21.1.10/neoforge-21.1.10-installer.jar',
      sha256: 'b'.repeat(64),
      bytes: 1234,
    };
    const project = {
      kind: 'minecraft' as const,
      subdirectory: '.' as const,
      version: '1.21.1',
      url: `https://piston-data.mojang.com/v1/objects/${'a'.repeat(40)}/server.jar`,
      sha1: 'a'.repeat(40),
      bytes: 1234,
      javaMajor: 21,
      hostPort: 25565,
      eulaAccepted: true as const,
      softwareArtifact,
    };
    const snapshot = createServiceInstallSnapshotV2(
      {
        id: 's',
        nodeId: 'n',
        memoryMb: 2048,
        cpuPercent: 100,
        diskMb: 4096,
        eggConfiguration: {
          runtimeVersion: '21',
          sourceType: 'FILES',
          profileId: null,
          environmentEncrypted: null,
          projectRepositoryUrl: null,
          projectRef: null,
          projectCommit: null,
          projectSubdirectory: null,
        },
      },
      { id: 'e', key: egg.id, version: egg.version },
      egg,
      project,
    );
    const payload = { ...snapshot, serviceId: 's', jobId: 'j' };
    expect(isServiceInstallPayloadV2(payload)).toBe(true);
    expect(
      isServiceInstallPayloadV2({
        ...payload,
        project: {
          ...project,
          softwareArtifact: {
            ...softwareArtifact,
            url: 'https://127.0.0.1/installer.jar',
          },
        },
      }),
    ).toBe(false);
  });
});
