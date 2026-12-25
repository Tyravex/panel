import { EventEmitter } from 'node:events';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { PluginPackageDownloadService } from '../plugin-package-download.service';
import { validatePluginDownloadUrl } from '../plugin-package-url';

jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));
jest.mock('node:https', () => ({ request: jest.fn() }));
const source =
  'https://github.com/Tyravex/tyravex-plugins/releases/download/v1.1.0/de.zip';
const dns = lookup as unknown as jest.Mock;
const http = request as unknown as jest.Mock<
  unknown,
  [
    unknown,
    {
      lookup: (host: string, options: object, callback: unknown) => void;
      headers: Record<string, unknown>;
    },
    (response: unknown) => void,
  ]
>;

describe('Plugin package download policy', () => {
  let service: PluginPackageDownloadService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new PluginPackageDownloadService();
    dns.mockResolvedValue([{ address: '140.82.112.3', family: 4 }]);
  });
  function respond(
    status: number,
    headers: object,
    chunks: Buffer[] = [Buffer.from('zip')],
    complete = true,
  ) {
    http.mockImplementationOnce(
      (
        _url: unknown,
        _options: unknown,
        callback: (response: unknown) => void,
      ) => {
        const req = Object.assign(new EventEmitter(), {
          end: () =>
            process.nextTick(() => {
              const response = Object.assign(new EventEmitter(), {
                statusCode: status,
                headers,
                complete,
                destroy: jest.fn(),
              });
              callback(response);
              for (const chunk of chunks) response.emit('data', chunk);
              response.emit('end');
            }),
        });
        return req;
      },
    );
  }
  it('accepts GitHub signed asset redirects and pins public DNS', async () => {
    respond(302, {
      location:
        'https://release-assets.githubusercontent.com/assets/de.zip?signature=fixture',
    });
    respond(200, { 'content-length': '3' });
    expect(await service.download(source)).toEqual(Buffer.from('zip'));
    const callback = jest.fn();
    http.mock.calls[1][1].lookup(
      'release-assets.githubusercontent.com',
      {},
      callback,
    );
    expect(callback).toHaveBeenCalledWith(null, '140.82.112.3', 4);
    expect(http.mock.calls[1][1].headers).not.toHaveProperty('Authorization');
  });
  it.each(['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1'])(
    'rejects unsafe DNS %s before HTTPS',
    async (address) => {
      dns.mockResolvedValue([
        { address, family: address.includes(':') ? 6 : 4 },
      ]);
      await expect(service.download(source)).rejects.toThrow(
        'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
      );
      expect(http).not.toHaveBeenCalled();
    },
  );
  it('rejects cross-host community redirects and unrelated GitHub redirects', async () => {
    respond(302, { location: 'https://untrusted.example.org/de.zip' });
    await expect(service.download(source)).rejects.toThrow(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
    expect(http).toHaveBeenCalledTimes(1);
    expect(() =>
      validatePluginDownloadUrl(
        'https://other.example.org/de.zip',
        new URL('https://community.example.org/de.zip'),
      ),
    ).toThrow();
  });
  it.each([
    { status: 404, headers: {} },
    { status: 200, headers: { 'content-length': String(21 * 1024 * 1024) } },
    { status: 200, headers: { 'content-encoding': 'gzip' } },
    { status: 200, headers: { 'content-length': '4' } },
  ])('rejects invalid or oversized responses %j', async (options) => {
    respond(options.status, options.headers);
    await expect(service.download(source)).rejects.toThrow(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
  });
  it('enforces streamed size even without a content-length header', async () => {
    respond(200, {}, [Buffer.alloc(20 * 1024 * 1024), Buffer.from('x')]);
    await expect(service.download(source)).rejects.toThrow(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
  });
  it('rejects incomplete streams', async () => {
    respond(200, {}, [Buffer.from('zip')], false);
    await expect(service.download(source)).rejects.toThrow(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
  });
  it('limits concurrent downloads and frees slots after failure', async () => {
    jest.useFakeTimers();
    dns.mockImplementation(() => new Promise(() => undefined));
    const first = service.download(source).catch((error: unknown) => error);
    const second = service.download(source).catch((error: unknown) => error);
    await expect(service.download(source)).rejects.toThrow(
      'PLUGIN_DOWNLOAD_BUSY',
    );
    await jest.advanceTimersByTimeAsync(30_000);
    expect(((await first) as Error).message).toBe(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
    expect(((await second) as Error).message).toBe(
      'PLUGIN_PACKAGE_DOWNLOAD_FAILED',
    );
    jest.useRealTimers();
    dns.mockResolvedValue([{ address: '140.82.112.3', family: 4 }]);
    respond(200, {});
    await expect(service.download(source)).resolves.toEqual(Buffer.from('zip'));
  });
  it.each([
    'http://github.com/file.zip',
    'https://127.0.0.1/a.zip',
    'https://[::ffff:127.0.0.1]/a.zip',
    'https://user:pass@github.com/a.zip',
    'https://github.com/a.zip?token=x',
  ])('rejects unsafe initial URL %s', (value) => {
    expect(() => validatePluginDownloadUrl(value)).toThrow();
  });
});
