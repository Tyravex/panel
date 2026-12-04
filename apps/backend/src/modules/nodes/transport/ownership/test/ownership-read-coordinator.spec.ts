import { OwnershipReadCoordinator } from '../ownership-read-coordinator';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};
describe('ownership database read coordination', () => {
  it('keeps an aborted database read reserved and starts a fresh query for the replacement session', async () => {
    const coordinator = new OwnershipReadCoordinator();
    const query = deferred<string[]>(),
      controller = new AbortController();
    const first = coordinator.read('node', () => query.promise, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(first).rejects.toMatchObject({
      code: 'OWNERSHIP_BUILD_ABORTED',
    });
    const fresh = jest.fn().mockResolvedValue(['new-service']);
    const second = coordinator.read('node', fresh);
    expect(fresh).not.toHaveBeenCalled();
    query.resolve(['old-service']);
    await expect(second).resolves.toEqual(['new-service']);
    expect(fresh).toHaveBeenCalledTimes(1);
  });
  it('does not launch a queued query after its own deadline expires', async () => {
    const coordinator = new OwnershipReadCoordinator();
    const query = deferred<string[]>(),
      controller = new AbortController();
    const first = coordinator.read('node', () => query.promise);
    const load = jest.fn().mockResolvedValue([]);
    const second = coordinator.read('node', load, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(second).rejects.toMatchObject({
      code: 'OWNERSHIP_BUILD_ABORTED',
    });
    query.resolve(['service']);
    await first;
    await Promise.resolve();
    expect(load).not.toHaveBeenCalled();
  });
  it('checks session identity again before launching a queued query', async () => {
    const coordinator = new OwnershipReadCoordinator(),
      query = deferred<string[]>();
    const first = coordinator.read('node', () => query.promise);
    let active = true;
    const load = jest.fn().mockResolvedValue([]);
    const second = coordinator.read('node', load, { isCurrent: () => active });
    active = false;
    const rejected = expect(second).rejects.toMatchObject({
      code: 'OWNERSHIP_BUILD_ABORTED',
    });
    query.resolve([]);
    await first;
    await rejected;
    expect(load).not.toHaveBeenCalled();
  });
  it('does not serialize unrelated nodes and releases a failed query without granting empty rights', async () => {
    const coordinator = new OwnershipReadCoordinator(),
      query = deferred<string[]>();
    const first = coordinator.read('node-a', () => query.promise);
    const failure = expect(first).rejects.toThrow('database unavailable');
    await expect(
      coordinator.read('node-b', () => Promise.resolve(['service-b'])),
    ).resolves.toEqual(['service-b']);
    query.reject(new Error('database unavailable'));
    await failure;
    await expect(
      coordinator.read('node-a', () => Promise.resolve(['fresh'])),
    ).resolves.toEqual(['fresh']);
  });
});
