import { CardIconCache } from '../card-icon-cache';
describe('Nonblocking card artwork', () => {
  afterEach(() => jest.useRealTimers());
  it('returns immediately, coalesces and publishes on the next read', async () => {
    const cache = new CardIconCache();
    let finish!: (value: null) => void;
    const load = jest.fn(
      () =>
        new Promise<null>((resolve) => {
          finish = resolve;
        }),
    );
    expect(cache.read('owner:session', 'service', load)).toBeNull();
    expect(cache.isRefreshing('owner:session')).toBe(true);
    expect(cache.read('owner:session', 'service', load)).toBeNull();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    finish(null);
    await Promise.resolve();
    await Promise.resolve();
    cache.read('owner:session', 'service', load);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('never restores an icon from an invalidated service/session', async () => {
    const cache = new CardIconCache();
    let finish!: (value: never) => void;
    const pending = new Promise<never>((resolve) => {
      finish = resolve;
    });
    cache.read('old', 'service', () => pending);
    await Promise.resolve();
    cache.invalidate('service');
    finish({ contentBase64: 'private' } as never);
    await Promise.resolve();
    await Promise.resolve();
    expect(
      cache.read('new', 'service', () => Promise.resolve(null)),
    ).toBeNull();
    expect(
      cache.read('old', 'service', () => Promise.resolve(null)),
    ).toBeNull();
  });
});
