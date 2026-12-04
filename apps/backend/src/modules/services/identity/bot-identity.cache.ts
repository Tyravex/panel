import type { BotIdentityStatus } from '@shared/types';
import type { BotIdentity } from './bot-identity.remote';

export interface BotIdentityResult {
  status: BotIdentityStatus;
  identity: BotIdentity | null;
  observedAt?: number;
  stale?: boolean;
  refreshing?: boolean;
}
const FRESH_MS = 5 * 60_000;
const LAST_GOOD_MS = 15 * 60_000;
const RETRY_MS = 30_000;
const FORCE_INTERVAL_MS = 10_000;
const LOAD_TIMEOUT_MS = 90_000;
const MAX_ENTRIES = 64;
const MAX_PENDING = 16;
interface Entry {
  value: BotIdentityResult;
  until: number;
  forcedAt?: number;
  success?: { identity: BotIdentity; at: number };
}
interface Pending {
  forcedAt?: number;
  timer?: NodeJS.Timeout;
}
const preparing = (): BotIdentityResult => ({
  status: 'PENDING',
  identity: null,
  refreshing: true,
});

/** Requests only observe state; slow credential and remote reads always run in the background. */
export class BotIdentityCache {
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Map<string, Pending>();
  private readonly active = new Set<Pending>();

  clear() {
    this.invalidate(() => true);
  }
  invalidate(matches: (key: string) => boolean) {
    for (const key of this.entries.keys())
      if (matches(key)) this.entries.delete(key);
    for (const [key, request] of this.pending)
      if (matches(key)) {
        clearTimeout(request.timer);
        this.pending.delete(key);
      }
  }
  isCurrentResult(key: string, value: BotIdentityResult) {
    if (!value.identity) return true;
    const entry = this.entries.get(key);
    return !!entry && this.recent(entry)?.identity === value.identity;
  }
  private recent(entry?: Entry) {
    return entry?.success && Date.now() - entry.success.at < LAST_GOOD_MS
      ? entry.success
      : undefined;
  }
  private value(entry: Entry): BotIdentityResult {
    if (entry.value.stale && !this.recent(entry))
      return { status: entry.value.status, identity: null };
    return entry.value;
  }
  private duringRefresh(entry?: Entry): BotIdentityResult {
    return entry && this.recent(entry)
      ? { ...this.value(entry), stale: true, refreshing: true }
      : preparing();
  }
  private store(key: string, entry: Entry) {
    if (this.entries.size >= MAX_ENTRIES && !this.entries.has(key))
      this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, entry);
  }
  private completed(
    result: BotIdentityResult,
    cached: Entry | undefined,
    forcedAt?: number,
  ): Entry {
    const at = Date.now();
    const transient = ['REMOTE_UNAVAILABLE', 'SOURCE_UNAVAILABLE'].includes(
      result.status,
    );
    const success =
      result.identity && ['READY', 'NO_AVATAR'].includes(result.status)
        ? { identity: result.identity, at }
        : transient
          ? this.recent(cached)
          : undefined;
    const retained = transient && !!success;
    return {
      value: {
        status: result.status,
        identity: retained ? success.identity : result.identity,
        ...(success ? { observedAt: success.at } : {}),
        ...(retained ? { stale: true } : {}),
      },
      success,
      forcedAt,
      until: at + (transient ? RETRY_MS : FRESH_MS),
    };
  }
  resolve(
    key: string,
    load: () => Promise<BotIdentityResult>,
    force = false,
  ): Promise<BotIdentityResult> {
    const now = Date.now(),
      cached = this.entries.get(key),
      running = this.pending.get(key);
    if (running) {
      if (force) running.forcedAt = now;
      return Promise.resolve(this.duringRefresh(cached));
    }
    if (
      cached &&
      ((!force && cached.until > now) ||
        (force &&
          cached.forcedAt !== undefined &&
          now - cached.forcedAt < FORCE_INTERVAL_MS))
    )
      return Promise.resolve(this.value(cached));
    if (this.active.size >= MAX_PENDING) {
      const entry = this.completed(
        { status: 'SOURCE_UNAVAILABLE', identity: null },
        cached,
        force ? now : cached?.forcedAt,
      );
      this.store(key, entry);
      return Promise.resolve(this.value(entry));
    }
    const request: Pending = { forcedAt: force ? now : cached?.forcedAt };
    this.pending.set(key, request);
    this.active.add(request);
    // Invalidating visibility or timing out never cancels the underlying helper/API work.
    const loading = Promise.resolve()
      .then(load)
      .finally(() => this.active.delete(request));
    const timeout = new Promise<BotIdentityResult>((resolve) => {
      request.timer = setTimeout(
        () => resolve({ status: 'SOURCE_UNAVAILABLE', identity: null }),
        LOAD_TIMEOUT_MS,
      );
      request.timer.unref();
    });
    void Promise.race([loading, timeout])
      .catch(
        (): BotIdentityResult => ({
          status: 'SOURCE_UNAVAILABLE',
          identity: null,
        }),
      )
      .then((result) => {
        if (this.pending.get(key) === request)
          this.store(key, this.completed(result, cached, request.forcedAt));
      })
      .finally(() => {
        clearTimeout(request.timer);
        if (this.pending.get(key) === request) this.pending.delete(key);
      });
    return Promise.resolve(this.duringRefresh(cached));
  }
}
