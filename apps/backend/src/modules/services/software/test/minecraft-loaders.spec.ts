import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { MinecraftLoaderProvider } from '../providers/minecraft-loader.provider';
import { fingerprintMinecraftArtifact } from '../providers/official-minecraft-artifact';
import { isMinecraftSoftwareArtifact } from '@shared/types';

jest.mock('../providers/official-minecraft-artifact', () => ({
  fingerprintMinecraftArtifact: jest.fn(),
}));
describe('official Minecraft engine recipes', () => {
  const getJson = jest.fn();
  const provider = new MinecraftLoaderProvider({
    getJson,
  } as unknown as RemoteJsonService);
  const hash = 'a'.repeat(64);
  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(fingerprintMinecraftArtifact)
      .mockResolvedValue({ sha256: hash, bytes: 1234 });
  });
  it('pins Purpur to a successful numeric build before hashing the download', async () => {
    getJson.mockResolvedValue({
      version: '1.21.1',
      build: '2329',
      result: 'SUCCESS',
    });
    const recipe = await provider.resolve('purpur', '1.21.1');
    expect(recipe.url).toBe(
      'https://api.purpurmc.org/v2/purpur/1.21.1/2329/download',
    );
    expect(recipe.sha256).toBe(hash);
    expect(isMinecraftSoftwareArtifact(recipe)).toBe(true);
    expect(fingerprintMinecraftArtifact).toHaveBeenCalledWith(recipe.url);
  });
  it('resolves a recommended modern Forge installer and rejects legacy launchers', async () => {
    getJson.mockResolvedValue({
      promos: { '1.21.1-recommended': '52.1.0', '1.16.5-latest': '36.2.0' },
    });
    expect(await provider.resolve('forge', '1.21.1')).toMatchObject({
      engine: 'forge',
      version: '52.1.0',
      gameVersion: '1.21.1',
      sha256: hash,
    });
    await expect(provider.resolve('forge', '1.16.5')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
  });
  it('intersects NeoForge loader versions with the selected game, excluding beta by default', async () => {
    getJson.mockResolvedValue({
      versions: ['21.1.8', '21.1.10', '21.2.1', '21.1.11-beta'],
    });
    expect(await provider.resolve('neoforge', '1.21.1')).toMatchObject({
      version: '21.1.10',
    });
    await expect(
      provider.resolve('neoforge', '1.21.1', '21.2.1'),
    ).rejects.toThrow('SOFTWARE_VERSION_UNAVAILABLE');
  });
  it('maps current four-part NeoForge releases to Minecraft 26.x versions', async () => {
    getJson.mockResolvedValue({
      versions: ['26.3.0.119', '26.4.0.1-beta', '21.1.10'],
    });
    expect(await provider.versions('neoforge')).toEqual(['26.3', '1.21.1']);
    expect(await provider.resolve('neoforge', '26.3')).toMatchObject({
      version: '26.3.0.119',
      gameVersion: '26.3',
    });
  });
  it('pins official Spigot BuildTools to its release digest and never accepts a supplied URL', async () => {
    getJson
      .mockResolvedValueOnce({ refs: { Spigot: 'b'.repeat(40) } })
      .mockResolvedValueOnce({
        tag_name: 'build/b203',
        assets: [
          { name: 'BuildTools.jar', digest: 'sha256:' + hash, size: 1234 },
        ],
      });
    const recipe = await provider.resolve('spigot', '1.21.1');
    expect(recipe).toMatchObject({
      version: 'b203',
      sha256: hash,
      url: 'https://github.com/SpigotMC/BuildTools/releases/download/build/b203/BuildTools.jar',
    });
    expect(isMinecraftSoftwareArtifact(recipe)).toBe(true);
    expect(
      isMinecraftSoftwareArtifact({
        ...recipe,
        url: 'https://example.com/BuildTools.jar',
      }),
    ).toBe(false);
    expect(fingerprintMinecraftArtifact).not.toHaveBeenCalled();
  });
  it('fails closed on unavailable builds and invalid provider metadata', async () => {
    getJson.mockResolvedValue({
      version: '1.21.1',
      build: '2329',
      result: 'FAILURE',
    });
    await expect(provider.resolve('purpur', '1.21.1')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
    expect(fingerprintMinecraftArtifact).not.toHaveBeenCalled();
  });
});
