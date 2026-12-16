import { performance } from 'node:perf_hooks';

export interface OwnershipReadContext {
  signal?: AbortSignal;
  isCurrent?: () => boolean;
  stage?: (stage: 'waiting' | 'database' | 'serialization') => void;
  observe?: (stage: 'waiting' | 'database', durationMs: number) => void;
}
function interrupted() {
  return Object.assign(new Error('Ownership read interrupted'), {
    code: 'OWNERSHIP_BUILD_ABORTED',
  });
}
function wait<T>(task: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return task;
  if (signal.aborted) return Promise.reject(interrupted());
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener('abort', abort);
      reject(interrupted());
    };
    signal.addEventListener('abort', abort, { once: true });
    task.then(
      (value) => {
        signal.removeEventListener('abort', abort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', abort);
        reject(
          error instanceof Error ? error : new Error('Ownership read failed'),
        );
      },
    );
  });
}

/** A timed-out database read retains its slot until it actually settles. */
export class OwnershipReadCoordinator {
  private readonly active = new Map<string, Promise<unknown>>();
  async read<T>(
    nodeId: string,
    load: () => Promise<T>,
    context: OwnershipReadContext = {},
  ): Promise<T> {
    const waitingAt = performance.now();
    if (this.active.has(nodeId)) context.stage?.('waiting');
    try {
      while (this.active.has(nodeId)) {
        const previous = this.active.get(nodeId)!;
        await wait(
          previous.catch(() => undefined),
          context.signal,
        );
      }
    } finally {
      context.observe?.('waiting', performance.now() - waitingAt);
    }
    if (context.signal?.aborted || context.isCurrent?.() === false)
      throw interrupted();
    context.stage?.('database');
    const started = performance.now();
    const task = load().finally(() => {
      context.observe?.('database', performance.now() - started);
      if (this.active.get(nodeId) === task) this.active.delete(nodeId);
    });
    this.active.set(nodeId, task);
    // Aborting a caller stops its wait, not the database query; release the slot only in task.finally().
    return wait(task, context.signal);
  }
}
