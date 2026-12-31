import { MinecraftSoftwareProvider } from '../providers/minecraft-software.provider';

describe('Folia official artifact selection', () => {
  const hash = 'a'.repeat(64);
  const build = {
    id: 6,
    channel: 'STABLE',
    downloads: {
      'server:default': {
        size: 53064151,
        checksums: { sha256: hash },
        url: `https://fill-data.papermc.io/v1/objects/${hash}/folia-1.21.8-6.jar`,
      },
    },
  };
  it('uses the Folia project and retains independent build/game identities', async () => {
    const remote = { getJson: jest.fn().mockResolvedValue([build]) };
    const result = await new MinecraftSoftwareProvider(remote).resolve(
      'folia',
      '1.21.8',
    );
    expect(remote.getJson).toHaveBeenCalledWith(
      'https://fill.papermc.io/v3/projects/folia/versions/1.21.8/builds',
    );
    expect(result).toMatchObject({
      engine: 'folia',
      version: '6',
      gameVersion: '1.21.8',
      sha256: hash,
      bytes: 53064151,
    });
  });
  it('does not silently select an experimental build', async () => {
    const remote = {
      getJson: jest
        .fn()
        .mockResolvedValue([{ ...build, channel: 'EXPERIMENTAL' }]),
    };
    await expect(
      new MinecraftSoftwareProvider(remote).resolve('folia', '1.21.8'),
    ).rejects.toThrow('SOFTWARE_VERSION_UNAVAILABLE');
  });
  it('lists game versions from Folia rather than Paper', async () => {
    const remote = {
      getJson: jest
        .fn()
        .mockResolvedValue({ versions: { '1.21': ['1.21.8'] } }),
    };
    await expect(
      new MinecraftSoftwareProvider(remote).versions('folia'),
    ).resolves.toEqual(['1.21.8']);
    expect(remote.getJson).toHaveBeenCalledWith(
      'https://fill.papermc.io/v3/projects/folia',
    );
  });
});
