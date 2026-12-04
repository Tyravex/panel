import { PanelReleasesService } from '../panel-releases.service';
import { stableReleaseVersion, newerStableVersion } from '../release-version';
const flush = () => new Promise((resolve) => setImmediate(resolve));
describe('Official panel release checks', () => {
  const original = global.fetch;
  let fetcher: jest.MockedFunction<typeof fetch>;
  let service: PanelReleasesService;
  beforeEach(() => {
    fetcher = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    global.fetch = fetcher;
    service = new PanelReleasesService();
  });
  afterEach(() => {
    service.onModuleDestroy();
    global.fetch = original;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const release = (tag = 'v1.2.3') =>
    new Response(
      JSON.stringify({
        tag_name: tag,
        published_at: '2026-12-01T10:00:00Z',
        draft: false,
        prerelease: false,
        body: 'Release notes',
      }),
      { status: 200, headers: { etag: '"first"' } },
    );
  it('accepts stable SemVer, compares numbers and rejects prereleases/invalid tags', () => {
    expect(stableReleaseVersion('v1.2.3+build.8')).toBe('1.2.3');
    expect(newerStableVersion('1.10.0', '1.9.9')).toBe(true);
    expect(newerStableVersion('1.2.3', 'development')).toBe(false);
    for (const tag of ['v01.2.3', 'latest', 'v1.0.0-rc.1', '../1.0.0'])
      expect(stableReleaseVersion(tag)).toBeNull();
  });
  it('returns immediately, coalesces checks and keeps development workspaces distinct', async () => {
    let finish!: (response: Response) => void;
    fetcher.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    expect(service.get()).toMatchObject({
      checking: true,
      latest: null,
      installation: 'development',
      updateAvailable: false,
    });
    service.get(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    finish(release());
    await flush();
    expect(service.get()).toMatchObject({
      checking: false,
      latest: { tag: 'v1.2.3', version: '1.2.3' },
      updateAvailable: false,
    });
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/Tyravex/panel/releases/latest',
    );
  });
  it('reuses ETag and retains last known release on a failed manual check', async () => {
    fetcher.mockResolvedValueOnce(release());
    service.get();
    await flush();
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 61_000);
    fetcher.mockResolvedValueOnce(new Response(null, { status: 304 }));
    service.get(true);
    await flush();
    expect(
      (fetcher.mock.calls[1][1]?.headers as Record<string, string>)[
        'If-None-Match'
      ],
    ).toBe('"first"');
    jest.spyOn(Date, 'now').mockReturnValue(now + 122_000);
    fetcher.mockResolvedValueOnce(new Response(null, { status: 429 }));
    service.get(true);
    await flush();
    expect(service.get()).toMatchObject({
      latest: { version: '1.2.3' },
      error: 'RATE_LIMITED',
    });
    jest.restoreAllMocks();
  });
  it('does not advertise a draft, prerelease or arbitrary URL from a response', async () => {
    fetcher.mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v2.0.0-rc.1',
          published_at: '2026-12-01',
          html_url: 'https://evil.invalid',
          prerelease: true,
        }),
      ),
    );
    service.get();
    await flush();
    expect(service.get()).toMatchObject({
      latest: null,
      error: 'RELEASE_UNAVAILABLE',
    });
  });
});
