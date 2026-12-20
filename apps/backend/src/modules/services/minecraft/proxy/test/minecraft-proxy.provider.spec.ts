import { MinecraftProxyProvider } from '../minecraft-proxy.provider';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';

describe('Official Minecraft proxy releases', () => {
  const getJson = jest.fn();
  const provider = new MinecraftProxyProvider({
    getJson,
  } as unknown as RemoteJsonService);
  beforeEach(() => jest.resetAllMocks());
  it('pins a recommended Velocity build by URL, digest and length', async () => {
    const sha256 = 'a'.repeat(64);
    getJson
      .mockResolvedValueOnce({ versions: { '3': ['3.5.1', '3.6.0-SNAPSHOT'] } })
      .mockResolvedValueOnce([
        {
          id: 615,
          channel: 'RECOMMENDED',
          downloads: {
            'server:default': {
              url: `https://fill-data.papermc.io/v1/objects/${sha256}/velocity.jar`,
              size: 12,
              checksums: { sha256 },
            },
          },
        },
      ]);
    expect(await provider.resolve('velocity', '3.5.1')).toMatchObject({
      version: '3.5.1-615',
      sha256,
      bytes: 12,
    });
  });
  it('rejects a mutable or foreign Velocity download', async () => {
    getJson
      .mockResolvedValueOnce({ versions: { '3': ['3.5.1'] } })
      .mockResolvedValueOnce([
        {
          id: 1,
          channel: 'STABLE',
          downloads: {
            'server:default': {
              url: 'https://example.com/latest.jar',
              size: 12,
              checksums: { sha256: 'a'.repeat(64) },
            },
          },
        },
      ]);
    await expect(provider.resolve('velocity', '3.5.1')).rejects.toThrow(
      'PROXY_VERSION_UNAVAILABLE',
    );
  });
  it('ignores draft and prerelease Bungee releases', async () => {
    getJson.mockResolvedValue([
      { tag_name: 'build/b2119', draft: false, prerelease: false },
      { tag_name: 'build/b2120', draft: true, prerelease: false },
      { tag_name: 'build/b2121', draft: false, prerelease: true },
    ]);
    expect(await provider.versions('bungeecord')).toEqual(['b2119']);
  });
  it('requires an official Bungee asset with a release digest', async () => {
    getJson
      .mockResolvedValueOnce([
        { tag_name: 'build/b2119', draft: false, prerelease: false },
      ])
      .mockResolvedValueOnce({
        draft: false,
        prerelease: false,
        assets: [
          {
            name: 'BungeeCord.jar',
            browser_download_url:
              'https://github.com/SpigotMC/BungeeCord/releases/download/build/b2119/BungeeCord.jar',
            digest: 'sha256:' + 'b'.repeat(64),
            size: 12,
          },
        ],
      });
    expect(await provider.resolve('bungeecord', 'b2119')).toMatchObject({
      engine: 'bungeecord',
      version: 'b2119',
      sha256: 'b'.repeat(64),
    });
    expect(getJson).toHaveBeenLastCalledWith(
      'https://api.github.com/repos/SpigotMC/BungeeCord/releases/tags/build%2Fb2119',
    );
  });
  it('does not interpolate unlisted version input into an upstream URL', async () => {
    getJson.mockResolvedValue({ versions: { '3': ['3.5.1'] } });
    await expect(provider.resolve('velocity', '../../other')).rejects.toThrow(
      'PROXY_VERSION_UNAVAILABLE',
    );
    expect(getJson).toHaveBeenCalledTimes(1);
  });
});
