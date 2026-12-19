import type { Prisma } from '@prisma/client';
import { minecraftInstallProject } from '../minecraft-install-project';

describe('persisted Minecraft engine installation and restart recipes', () => {
  const artifact = {
    engine: 'neoforge',
    version: '21.1.10',
    gameVersion: '1.21.1',
    url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/21.1.10/neoforge-21.1.10-installer.jar',
    sha256: 'b'.repeat(64),
    bytes: 1234,
  };
  const config = {
    version: '1.21.1',
    artifactUrl: `https://piston-data.mojang.com/v1/objects/${'a'.repeat(40)}/server.jar`,
    artifactSha1: 'a'.repeat(40),
    artifactBytes: 1234,
    javaMajor: 21,
    eulaAcceptedAt: new Date(),
  };
  function fixture(runtime: unknown, engine = 'neoforge') {
    return {
      serviceMinecraftConfiguration: {
        findUnique: jest.fn().mockResolvedValue(config),
      },
      servicePortAllocation: {
        findUnique: jest.fn().mockResolvedValue({
          nodeId: 'n',
          protocol: 'tcp',
          hostPort: 25570,
          bindIp: '127.0.0.1',
        }),
      },
      service: {
        findUnique: jest.fn().mockResolvedValue({
          eggId: 'e',
          egg: { manifest: { catalog: { minecraft: { engine } } } },
        }),
      },
      serviceSoftwareConfiguration: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ engine, gameVersion: '1.21.1', runtime }),
      },
    };
  }
  it('pins initial recipes to the selected Egg and allocated port', async () => {
    const tx = fixture({ initialEggId: 'e', initialArtifact: artifact });
    expect(
      await minecraftInstallProject(
        tx as unknown as Prisma.TransactionClient,
        's',
        'n',
      ),
    ).toMatchObject({
      softwareArtifact: artifact,
      hostPort: 25570,
      hostIp: '127.0.0.1',
    });
    tx.service.findUnique.mockResolvedValue({
      eggId: 'other',
      egg: { manifest: { catalog: { minecraft: { engine: 'neoforge' } } } },
    });
    await expect(
      minecraftInstallProject(
        tx as unknown as Prisma.TransactionClient,
        's',
        'n',
      ),
    ).rejects.toThrow('MINECRAFT_CONFIGURATION_REQUIRED');
  });
  it('reuses successful software operations on restart without re-resolving upstream aliases', async () => {
    const tx = fixture({
      payload: {
        serviceId: 's',
        nodeId: 'n',
        project: { kind: 'minecraft', softwareArtifact: artifact },
      },
      artifact,
    });
    expect(
      (
        await minecraftInstallProject(
          tx as unknown as Prisma.TransactionClient,
          's',
          'n',
        )
      ).softwareArtifact,
    ).toEqual(artifact);
  });
  it('keeps manually adopted JARs startable without inventing a managed installer', async () => {
    const tx = fixture(
      {
        payload: {
          serviceId: 's',
          nodeId: 'n',
          project: { kind: 'minecraft' },
        },
      },
      'custom',
    );
    tx.serviceSoftwareConfiguration.findUnique.mockResolvedValue({
      engine: 'custom',
      gameVersion: '1.21.1',
      management: 'CUSTOM',
      runtime: {
        payload: {
          serviceId: 's',
          nodeId: 'n',
          project: { kind: 'minecraft' },
        },
      },
    });
    expect(
      (
        await minecraftInstallProject(
          tx as unknown as Prisma.TransactionClient,
          's',
          'n',
        )
      ).softwareArtifact,
    ).toBeUndefined();
  });
  it('rejects stale game versions and substituted installer origins', async () => {
    for (const invalid of [
      { ...artifact, url: 'https://example.com/installer.jar' },
      { ...artifact, engine: 'forge' },
    ]) {
      const tx = fixture({ initialEggId: 'e', initialArtifact: invalid });
      await expect(
        minecraftInstallProject(
          tx as unknown as Prisma.TransactionClient,
          's',
          'n',
        ),
      ).rejects.toThrow('MINECRAFT_CONFIGURATION_REQUIRED');
    }
  });
});
