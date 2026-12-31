import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { QuiltSoftwareProvider } from '../providers/quilt-software.provider';

const installer = () => ({
  version: '0.15.1',
  file_size: 8734533,
  hashes: { sha256: 'a'.repeat(64) },
  url: 'https://maven.quiltmc.org/repository/release/org/quiltmc/quilt-installer/0.15.1/quilt-installer-0.15.1.jar',
});
describe('Quilt official coordinates', () => {
  function fixture(loaders = ['0.20.0-beta.9', '0.29.2', '0.30.2']) {
    const release = installer();
    const getJson = jest.fn(async (url: string) =>
      url.endsWith('/installer')
        ? [release]
        : url.endsWith('/game')
          ? [{ version: '1.21.8' }, { version: '../bad' }]
          : loaders.map((value) => ({ loader: { version: value } })),
    );
    return {
      release,
      getJson,
      provider: new QuiltSoftwareProvider({
        getJson,
      } as unknown as RemoteJsonService),
    };
  }
  it('orders stable loaders and pins the installer hash, size and official URL', async () => {
    const { provider } = fixture();
    expect(await provider.resolve('1.21.8')).toEqual({
      engine: 'quilt',
      version: '0.30.2',
      loader: '0.30.2',
      installer: '0.15.1',
      gameVersion: '1.21.8',
      url: installer().url,
      sha256: 'a'.repeat(64),
      bytes: 8734533,
    });
    expect(await provider.versions()).toEqual(['1.21.8']);
  });
  it('resolves an explicitly available stable loader and rejects unavailable versions', async () => {
    const { provider } = fixture();
    expect((await provider.resolve('1.21.8', '0.29.2')).loader).toBe('0.29.2');
    await expect(provider.resolve('1.21.8', '9.9.9')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
    await expect(provider.resolve('1.21.8', '0.20.0-beta.9')).rejects.toThrow(
      'SOFTWARE_VERSION_INVALID',
    );
  });
  it('rejects hostile download hosts and unbounded installer metadata', async () => {
    const { provider, release } = fixture();
    release.url = 'https://example.com/installer.jar';
    await expect(provider.resolve('1.21.8')).rejects.toThrow(
      'SOFTWARE_PROVIDER_INVALID',
    );
    release.url = installer().url;
    release.file_size = 33 * 1048576;
    await expect(provider.resolve('1.21.8')).rejects.toThrow(
      'SOFTWARE_PROVIDER_INVALID',
    );
  });
  it('does not silently select beta-only loader catalogs', async () => {
    await expect(
      fixture(['0.20.0-beta.9']).provider.resolve('1.21.8'),
    ).rejects.toThrow('SOFTWARE_VERSION_UNAVAILABLE');
  });
});
