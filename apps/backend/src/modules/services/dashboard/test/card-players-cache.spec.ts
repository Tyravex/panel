import { CardPlayersCache } from '../card-players-cache';
import type { MinecraftPlayerStatus } from '@shared/types';

const reading = (online = 3): MinecraftPlayerStatus => ({
  state: 'online',
  online,
  max: 20,
  measuredAt: new Date().toISOString(),
});
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
describe('optional player counts cache', () => {
  afterEach(() => jest.useRealTimers());
  it('returns cold immediately and coalesces the actual in-flight work', async () => {
    const cache = new CardPlayersCache();
    let finish!: (value: MinecraftPlayerStatus) => void;
    const load = jest.fn(
      () =>
        new Promise<MinecraftPlayerStatus>((resolve) => {
          finish = resolve;
        }),
    );
    expect(cache.read('owner:session', 'service', load)).toEqual({
      players: null,
      refreshing: true,
    });
    cache.read('owner:session', 'service', load);
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    finish(reading());
    await flush();
    expect(cache.read('owner:session', 'service', load)).toMatchObject({
      players: { online: 3 },
      refreshing: false,
    });
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('serves last good counts only within their original bounded measurement age', async () => {
    jest.useFakeTimers();
    const cache = new CardPlayersCache();
    const load = jest
      .fn<Promise<MinecraftPlayerStatus | null>, []>()
      .mockResolvedValueOnce(reading());
    cache.read('key', 'service', load);
    await flush();
    const original = cache.read('key', 'service', load).players!;
    load.mockImplementation(() => new Promise(() => {}));
    await jest.advanceTimersByTimeAsync(15000);
    expect(cache.read('key', 'service', load)).toEqual({
      players: original,
      refreshing: true,
    });
    await flush();
    expect(load).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(7001);
    expect(cache.read('key', 'service', load)).toEqual({
      players: null,
      refreshing: true,
    });
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('does not repopulate invalidated or foreign owner/session entries', async () => {
    const cache = new CardPlayersCache();
    let finish!: (value: MinecraftPlayerStatus) => void;
    cache.read(
      'old-owner-session',
      'service',
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await flush();
    cache.invalidate('service');
    finish(reading());
    await flush();
    expect(
      cache.read('new-owner-session', 'service', () => new Promise(() => {}))
        .players,
    ).toBeNull();
    expect(
      cache.read('old-owner-session', 'service', () => new Promise(() => {}))
        .players,
    ).toBeNull();
  });
  it('keeps failure backoff and never fabricates a successful zero count', async () => {
    jest.useFakeTimers();
    const cache = new CardPlayersCache();
    const load = jest.fn().mockRejectedValue(new Error('unavailable'));
    cache.read('key', 'service', load);
    await flush();
    expect(cache.read('key', 'service', load)).toEqual({
      players: null,
      refreshing: false,
    });
    expect(load).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2001);
    expect(cache.read('key', 'service', load).refreshing).toBe(true);
    await flush();
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('refreshes mismatched counts without joining and leaves timestamp reconciliation to the caller', async () => {
    const cache = new CardPlayersCache();
    const load = jest
      .fn<Promise<MinecraftPlayerStatus | null>, []>()
      .mockResolvedValueOnce({ ...reading(0), state: 'stopped' });
    cache.read('key', 'service', load, false);
    await flush();
    load.mockImplementation(() => new Promise(() => {}));
    expect(cache.read('key', 'service', load, true)).toMatchObject({
      players: { online: 0, max: 20, state: 'stopped' },
      refreshing: true,
    });
    await flush();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
