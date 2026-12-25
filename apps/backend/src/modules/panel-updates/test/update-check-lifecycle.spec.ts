import { asyncFixture } from '@/common/test/async-fixture';
import { DEFAULT_PANEL_UPDATE_SETTINGS } from '@shared/types';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PanelUpdateHistoryService } from '../panel-update-history.service';
import { PanelReleasesService } from '../panel-releases.service';
import { PANEL_BUILD } from '../panel-build';
jest.mock('../panel-build', () => ({
  PANEL_BUILD: {
    version: '1.0.0-rc.1',
    channel: 'prerelease',
    commit: 'a'.repeat(40),
    builtAt: null,
  },
}));
const flush = () => new Promise((resolve) => setImmediate(resolve));
const payload = (tag: string, prerelease = true) => ({
  tag_name: tag,
  published_at: '2026-12-13T10:00:00Z',
  draft: false,
  prerelease,
});
describe('Configurable background panel release checks', () => {
  let service: PanelReleasesService;
  let settings = structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS);
  let fetcher: jest.Mock<Promise<Response>, Parameters<typeof fetch>>;
  const record = jest.fn();
  const original = global.fetch;
  beforeEach(() => {
    settings = structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS);
    fetcher = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    global.fetch = fetcher;
    record.mockReset();
    record.mockResolvedValue(undefined);
    service = new PanelReleasesService(
      {
        read: jest.fn(
          asyncFixture(() => ({ value: structuredClone(settings) })),
        ),
      } as unknown as ConfigurationRepository,
      { record } as unknown as PanelUpdateHistoryService,
    );
  });
  afterEach(async () => {
    await service.onModuleDestroy();
    global.fetch = original;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  it('disables automatic network requests but preserves manual checks', async () => {
    settings.automaticChecks = false;
    expect(await service.get()).toMatchObject({ checking: false });
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValue(
      new Response(JSON.stringify(payload('v1.0.0', false))),
    );
    await service.get(true);
    await flush();
    expect((await service.get()).latest?.version).toBe('1.0.0');
    await service.get(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        result: 'SUCCESS',
        channel: 'stable',
        version: '1.0.0',
      }),
    );
  });
  it('uses the release list for beta/RC and applies ignore/pin without offering downgrades', async () => {
    settings.channel = 'testing';
    fetcher.mockResolvedValue(
      new Response(
        JSON.stringify([payload('v1.0.0-rc.2'), payload('v1.0.0-beta.9')]),
      ),
    );
    await service.get();
    await flush();
    expect(fetcher.mock.calls[0][0]).toContain('/releases?per_page=100');
    expect(await service.get()).toMatchObject({
      updateAvailable: true,
      latest: { version: '1.0.0-rc.2' },
    });
    settings.ignoredVersions = ['1.0.0-rc.2'];
    expect(await service.get()).toMatchObject({
      updateAvailable: false,
      eligibility: 'IGNORED',
    });
    settings.ignoredVersions = [];
    settings.pinnedVersion = '1.0.0-beta.9';
    fetcher.mockResolvedValue(
      new Response(JSON.stringify([payload('v1.0.0-beta.9')])),
    );
    await service.get();
    await flush();
    expect(await service.get()).toMatchObject({
      updateAvailable: false,
      eligibility: 'PINNED',
    });
  });
  it('does not let an old in-flight channel overwrite the new result', async () => {
    let finish!: (value: Response) => void;
    fetcher.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await service.get();
    const signal = fetcher.mock.calls[0][1]!.signal as AbortSignal;
    settings.channel = 'testing';
    fetcher.mockResolvedValueOnce(
      new Response(JSON.stringify([payload('v1.0.0-rc.2')])),
    );
    await service.get();
    await flush();
    expect(signal.aborted).toBe(true);
    finish(new Response(JSON.stringify(payload('v9.0.0', false))));
    await flush();
    expect((await service.get()).latest?.version).toBe('1.0.0-rc.2');
    expect(record).toHaveBeenCalledTimes(1);
  });
  it('checks on a background timer and stops network work after destruction', async () => {
    jest.useFakeTimers();
    settings.automaticChecks = false;
    service.onModuleInit();
    await Promise.resolve();
    expect(fetcher).not.toHaveBeenCalled();
    settings.automaticChecks = true;
    fetcher.mockResolvedValue(
      new Response(JSON.stringify(payload('v1.0.0', false))),
    );
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(7 * 3600000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('never classifies a development checkout as an installable release', async () => {
    Object.assign(PANEL_BUILD, {
      version: 'development',
      channel: 'development',
    });
    fetcher.mockResolvedValue(
      new Response(JSON.stringify(payload('v1.0.0', false))),
    );
    try {
      await service.get();
      await flush();
      expect(await service.get()).toMatchObject({
        updateAvailable: false,
        eligibility: 'DEVELOPMENT',
        executor: { available: false },
      });
    } finally {
      Object.assign(PANEL_BUILD, {
        version: '1.0.0-rc.1',
        channel: 'prerelease',
      });
    }
  });
});
