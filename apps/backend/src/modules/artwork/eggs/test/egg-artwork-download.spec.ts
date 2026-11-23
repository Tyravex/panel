import { EventEmitter } from 'node:events';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { EggArtworkDownloadService } from '../egg-artwork-download.service';
jest.mock('node:dns/promises', () => ({ lookup: jest.fn() }));
jest.mock('node:https', () => ({ request: jest.fn() }));
describe('pinned Egg artwork download', () => {
  const source = `https://raw.githubusercontent.com/org/repo/${'a'.repeat(40)}/art/banner.webp`;
  const service = new EggArtworkDownloadService();
  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(lookup)
      .mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as never);
  });
  function respond(status: number, headers = {}) {
    jest.mocked(request).mockImplementation(((
      _url: unknown,
      _options: unknown,
      callback: (value: unknown) => void,
    ) => {
      const response = Object.assign(new EventEmitter(), {
        statusCode: status,
        headers,
        destroy: jest.fn(),
      });
      return Object.assign(new EventEmitter(), {
        end: () => {
          callback(response);
          response.emit('data', Buffer.from('image'));
          response.emit('end');
        },
      });
    }) as never);
  }
  it('downloads bytes over a DNS-pinned connection', async () => {
    respond(200);
    await expect(service.download(source)).resolves.toEqual(
      Buffer.from('image'),
    );
    expect(jest.mocked(request).mock.calls[0][1]).toMatchObject({
      agent: false,
    });
  });
  it('refuses private DNS results and unpinned or arbitrary hosts before sending', async () => {
    await expect(
      service.download('https://example.org/banner.png'),
    ).rejects.toThrow();
    await expect(
      service.download(
        'https://raw.githubusercontent.com/org/repo/main/banner.png',
      ),
    ).rejects.toThrow();
    jest
      .mocked(lookup)
      .mockResolvedValue([{ address: '127.0.0.1', family: 4 }] as never);
    await expect(service.download(source)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
  it.each([
    [302, {}],
    [200, { 'content-encoding': 'gzip' }],
    [200, { 'content-length': '5242881' }],
  ])(
    'rejects redirects, encoded or oversized responses %j',
    async (status, headers) => {
      respond(status, headers);
      await expect(service.download(source)).rejects.toThrow();
    },
  );
});
