import type { MinecraftPlayerStatus } from '@shared/types';

const FRESH_MS = 5000;
const MAX_AGE_MS = 22000;
const RETRY_MS = 2000;
type Entry = {
  serviceId: string;
  value: MinecraftPlayerStatus | null;
  until: number;
  expectedRunning?: boolean;
  pending?: Promise<void>;
};

/** Player counts are optional; no cold or stale read joins the HTTP response. */
export class CardPlayersCache {
  private readonly entries = new Map<string, Entry>();
  invalidate(serviceId?: string) {
    for (const [key, entry] of this.entries)
      if (!serviceId || entry.serviceId === serviceId) this.entries.delete(key);
  }
  read(
    key: string,
    serviceId: string,
    load: () => Promise<MinecraftPlayerStatus | null>,
    expectedRunning?: boolean | null,
    onRefresh?: () => void,
  ): { players: MinecraftPlayerStatus | null; refreshing: boolean } {
    let entry = this.entries.get(key);
    if (!entry) {
      if (this.entries.size >= 256) {
        const idle = [...this.entries].find(
          ([, candidate]) => !candidate.pending,
        )?.[0];
        if (!idle) return { players: null, refreshing: false };
        this.entries.delete(idle);
      }
      entry = { serviceId, value: null, until: 0 };
      this.entries.set(key, entry);
    }
    const mismatch =
      entry.value &&
      typeof expectedRunning === 'boolean' &&
      ((expectedRunning && entry.value.state === 'stopped') ||
        (!expectedRunning && entry.value.state === 'online'));
    if (mismatch && entry.expectedRunning !== expectedRunning) entry.until = 0;
    if (typeof expectedRunning === 'boolean')
      entry.expectedRunning = expectedRunning;
    if (!entry.pending && entry.until <= Date.now()) {
      const current = entry;
      onRefresh?.();
      current.pending = Promise.resolve()
        .then(load)
        .then(
          (value) => {
            if (this.entries.get(key) !== current) return;
            if (value) current.value = value;
            current.until = Date.now() + (value ? FRESH_MS : RETRY_MS);
          },
          () => {
            if (this.entries.get(key) === current)
              current.until = Date.now() + RETRY_MS;
          },
        )
        .finally(() => {
          current.pending = undefined;
        });
    }
    const at = entry.value ? Date.parse(entry.value.measuredAt) : NaN;
    const recent =
      Number.isFinite(at) &&
      at <= Date.now() + 5000 &&
      Date.now() - at < MAX_AGE_MS;
    return {
      // Reconcile observations by their timestamps at the response boundary.
      players: recent ? entry.value : null,
      refreshing: !!entry.pending || !!mismatch,
    };
  }
}
