/** One-shot signal owned by this process, never an externally supplied command. */
let notify: ((id: string) => void) | undefined;
let pending: string | undefined;
let lastSignal: string | undefined;
export function waitForPanelReset(): Promise<string> {
  return new Promise((resolve) => {
    notify = resolve;
    if (pending) {
      const id = pending;
      pending = undefined;
      notify(id);
    }
  });
}
export function signalPanelReset(id: string) {
  if (lastSignal === id) return;
  lastSignal = id;
  if (notify) {
    const callback = notify;
    notify = undefined;
    callback(id);
  } else pending = id;
}
