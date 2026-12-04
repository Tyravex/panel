import {
  BotIdentityCache,
  type BotIdentityResult,
} from '../bot-identity.cache';

const ready = (name = 'First'): BotIdentityResult => ({
  status: 'READY',
  identity: {
    platform: 'discord',
    name,
    version: name,
    avatar: Buffer.from(name),
    mime: 'image/png',
  },
});
const failed: BotIdentityResult = {
  status: 'REMOTE_UNAVAILABLE',
  identity: null,
};
const pending = { status: 'PENDING', identity: null, refreshing: true };
const flush = () => new Promise<void>((done) => setImmediate(done));
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe('bot identity refresh policy', () => {
  let cache: BotIdentityCache;
  let now: number;
  beforeEach(() => {
    cache = new BotIdentityCache();
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    cache.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  it('immediately returns cold pending and coalesces ordinary and forced requests', async () => {
    const request = deferred<BotIdentityResult>();
    const load = jest.fn(() => request.promise);
    expect(await cache.resolve('key', load)).toEqual(pending);
    expect(await cache.resolve('key', load, true)).toEqual(pending);
    expect(await cache.resolve('key', load)).toEqual(pending);
    expect(load).toHaveBeenCalledTimes(1);
    request.resolve(ready());
    await flush();
    expect(await cache.resolve('key', load)).toMatchObject({
      status: 'READY',
      observedAt: now,
    });
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('reuses the identity for five minutes instead of reloading it every minute', async () => {
    const load = jest.fn().mockResolvedValue(ready());
    await cache.resolve('key', load);
    await flush();
    for (const elapsed of [60_000, 120_000, 299_999]) {
      now = 1_000_000 + elapsed;
      expect((await cache.resolve('key', load)).identity?.name).toBe('First');
    }
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('returns last good immediately and shares one forced background refresh', async () => {
    const update = deferred<BotIdentityResult>();
    const load = jest
      .fn()
      .mockResolvedValueOnce(ready())
      .mockReturnValue(update.promise);
    await cache.resolve('key', load);
    await flush();
    now += 300_001;
    const values = await Promise.all([
      cache.resolve('key', load),
      cache.resolve('key', load, true),
    ]);
    for (const value of values)
      expect(value).toMatchObject({
        stale: true,
        refreshing: true,
        identity: ready().identity,
      });
    expect(load).toHaveBeenCalledTimes(2);
    update.resolve(ready('Updated'));
    await flush();
    expect((await cache.resolve('key', load, true)).identity?.name).toBe(
      'Updated',
    );
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('retains last good during an outage without extending observedAt or maximum age', async () => {
    const load = jest
      .fn()
      .mockResolvedValueOnce(ready())
      .mockResolvedValue(failed);
    await cache.resolve('key', load);
    await flush();
    now += 300_001;
    await cache.resolve('key', load, true);
    await flush();
    expect(await cache.resolve('key', load)).toMatchObject({
      status: 'REMOTE_UNAVAILABLE',
      stale: true,
      observedAt: 1_000_000,
      identity: ready().identity,
    });
    now += 500_000;
    await cache.resolve('key', load, true);
    await flush();
    expect((await cache.resolve('key', load)).identity?.name).toBe('First');
    now += 100_000;
    expect((await cache.resolve('key', load, true)).identity).toBeNull();
    await flush();
    expect((await cache.resolve('key', load)).identity).toBeNull();
  });
  it('backs off failures when no prior identity exists', async () => {
    const load = jest
      .fn()
      .mockResolvedValueOnce(failed)
      .mockResolvedValue(ready());
    await cache.resolve('key', load);
    await flush();
    now += 29_999;
    expect((await cache.resolve('key', load)).status).toBe(
      'REMOTE_UNAVAILABLE',
    );
    expect(load).toHaveBeenCalledTimes(1);
    now += 2;
    expect(await cache.resolve('key', load)).toEqual(pending);
    await flush();
    expect((await cache.resolve('key', load)).status).toBe('READY');
    expect(load).toHaveBeenCalledTimes(2);
  });
  it.each<BotIdentityResult>([
    { status: 'TOKEN_MISSING', identity: null },
    { status: 'TOKEN_AMBIGUOUS', identity: null },
    {
      status: 'NO_AVATAR',
      identity: { platform: 'discord', name: 'No avatar' },
    },
  ])('drops an old avatar for a confirmed %s result', async (result) => {
    const load = jest
      .fn()
      .mockResolvedValueOnce(ready())
      .mockResolvedValue(result);
    await cache.resolve('key', load);
    await flush();
    await cache.resolve('key', load, true);
    await flush();
    expect(await cache.resolve('key', load)).toMatchObject(result);
  });
  it('never borrows identities across actor, source or configuration keys', async () => {
    const load = jest
      .fn()
      .mockResolvedValueOnce(ready())
      .mockResolvedValue(failed);
    await cache.resolve('owner7:revision1:panel', load);
    await flush();
    for (const key of [
      'owner8:revision1:panel',
      'owner7:revision2:panel',
      'owner7:revision1:file',
    ]) {
      expect(await cache.resolve(key, load)).toEqual(pending);
    }
    await flush();
  });
  it('ignores a late invalidated request without releasing its replacement', async () => {
    const old = deferred<BotIdentityResult>(),
      next = deferred<BotIdentityResult>();
    await cache.resolve('key', () => old.promise);
    cache.invalidate((key) => key === 'key');
    const load = jest.fn(() => next.promise);
    await cache.resolve('key', load);
    old.resolve(ready('Old'));
    await flush();
    expect(await cache.resolve('key', load)).toEqual(pending);
    expect(load).toHaveBeenCalledTimes(1);
    next.resolve(ready('Current'));
    await flush();
    expect((await cache.resolve('key', load)).identity?.name).toBe('Current');
  });
  it('bounds a stuck loader and discards completion after its deadline', async () => {
    jest.useFakeTimers();
    const late = deferred<BotIdentityResult>();
    const load = jest.fn(() => late.promise);
    expect(await cache.resolve('key', load)).toEqual(pending);
    await jest.advanceTimersByTimeAsync(90_000);
    expect(await cache.resolve('key', load)).toEqual({
      status: 'SOURCE_UNAVAILABLE',
      identity: null,
    });
    late.resolve(ready('Late'));
    await jest.advanceTimersByTimeAsync(0);
    expect((await cache.resolve('key', load)).identity).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('limits concurrent cold loaders and backs off overflow rather than growing a queue', async () => {
    const requests = Array.from({ length: 16 }, () =>
      deferred<BotIdentityResult>(),
    );
    await Promise.all(
      requests.map((request, index) =>
        cache.resolve(String(index), () => request.promise),
      ),
    );
    const overflow = jest.fn().mockResolvedValue(ready());
    expect(await cache.resolve('overflow', overflow)).toEqual({
      status: 'SOURCE_UNAVAILABLE',
      identity: null,
    });
    expect(overflow).not.toHaveBeenCalled();
    requests.forEach((request) => request.resolve(ready()));
    await flush();
    expect((await cache.resolve('overflow', overflow)).status).toBe(
      'SOURCE_UNAVAILABLE',
    );
    now += 30_001;
    expect(await cache.resolve('overflow', overflow)).toEqual(pending);
    await flush();
    expect(overflow).toHaveBeenCalledTimes(1);
  });
  it.each(['invalidate', 'clear', 'deadline'] as const)(
    'keeps physical slots occupied after %s until the actual loaders settle',
    async (discard) => {
      if (discard === 'deadline') jest.useFakeTimers();
      const requests = Array.from({ length: 16 }, () =>
        deferred<BotIdentityResult>(),
      );
      await Promise.all(
        requests.map((request, index) =>
          cache.resolve(String(index), () => request.promise),
        ),
      );
      if (discard === 'invalidate') cache.invalidate(() => true);
      else if (discard === 'clear') cache.clear();
      else await jest.advanceTimersByTimeAsync(90_000);

      const replacement = jest.fn().mockResolvedValue(ready('Replacement'));
      expect(await cache.resolve('overflow', replacement)).toEqual({
        status: 'SOURCE_UNAVAILABLE',
        identity: null,
      });
      expect(replacement).not.toHaveBeenCalled();

      requests[0].resolve(ready('Obsolete'));
      if (discard === 'deadline') await jest.advanceTimersByTimeAsync(0);
      else await flush();
      expect(await cache.resolve('new-key', replacement)).toEqual(pending);
      expect(replacement).toHaveBeenCalledTimes(1);

      requests
        .slice(1)
        .forEach((request) => request.resolve(ready('Obsolete')));
      if (discard === 'deadline') await jest.advanceTimersByTimeAsync(0);
      else await flush();
      expect(await cache.resolve('0', replacement, true)).toEqual(pending);
      if (discard === 'deadline') await jest.advanceTimersByTimeAsync(0);
      else await flush();
      expect((await cache.resolve('0', replacement)).identity?.name).toBe(
        'Replacement',
      );
      expect(replacement).toHaveBeenCalledTimes(2);
    },
  );
});
