import { ChildProcess } from 'node:child_process';
import { waitForBrowserExit } from './helpers/browser-process';

describe('owned browser process shutdown', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('cancels the deadline and exit listener when the browser exits first', async () => {
    const child = new ChildProcess();
    const finished = waitForBrowserExit(child, 2000);
    expect(jest.getTimerCount()).toBe(1);
    child.emit('exit', 0, null);
    await finished;
    expect(jest.getTimerCount()).toBe(0);
    expect(child.listenerCount('exit')).toBe(0);
  });

  it('removes its listener when shutdown reaches the deadline', async () => {
    const child = new ChildProcess();
    const finished = waitForBrowserExit(child, 2000);
    await jest.advanceTimersByTimeAsync(2000);
    await finished;
    expect(jest.getTimerCount()).toBe(0);
    expect(child.listenerCount('exit')).toBe(0);
  });

  it.each([
    { exitCode: 0, signalCode: null },
    { exitCode: null, signalCode: 'SIGTERM' },
  ])('does not register handles for a finished browser: %j', async (state) => {
    const child = new ChildProcess();
    Object.defineProperties(child, {
      exitCode: { value: state.exitCode },
      signalCode: { value: state.signalCode },
    });
    await waitForBrowserExit(child, 2000);
    expect(jest.getTimerCount()).toBe(0);
    expect(child.listenerCount('exit')).toBe(0);
  });
});
