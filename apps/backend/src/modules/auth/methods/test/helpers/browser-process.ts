import type { ChildProcess } from 'node:child_process';

/** Bound browser shutdown without leaving a losing timeout or exit listener alive. */
export async function waitForBrowserExit(
  child: ChildProcess,
  timeoutMs: number,
): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    const finished = () => {
      clearTimeout(timer);
      child.removeListener('exit', finished);
      resolve();
    };
    const timer = setTimeout(finished, timeoutMs);
    child.once('exit', finished);
  });
}
