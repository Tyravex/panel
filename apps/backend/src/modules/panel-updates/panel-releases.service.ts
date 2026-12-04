import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PanelReleaseStatus } from '@shared/types';
import { PANEL_BUILD } from './panel-build';
import { newerStableVersion, stableReleaseVersion } from './release-version';

const endpoint = 'https://api.github.com/repos/Tyravex/panel/releases/latest';
const fallback = 'https://github.com/Tyravex/panel/releases';
@Injectable()
export class PanelReleasesService implements OnModuleDestroy {
  private latest: PanelReleaseStatus['latest'] = null;
  private checkedAt: string | null = null;
  private etag = '';
  private nextCheck = 0;
  private lastAttempt = 0;
  private pending?: Promise<void>;
  private error: PanelReleaseStatus['error'] = null;
  private stopped = false;
  private abort?: AbortController;
  onModuleDestroy() {
    this.stopped = true;
    this.abort?.abort();
  }
  get(force = false): PanelReleaseStatus {
    // Return cached status immediately; GitHub latency never blocks the overview.
    if (
      !this.stopped &&
      !this.pending &&
      (Date.now() >= this.nextCheck ||
        (force && Date.now() - this.lastAttempt >= 60_000))
    ) {
      this.lastAttempt = Date.now();
      this.nextCheck = Date.now() + 6 * 60 * 60 * 1000;
      this.pending = this.refresh().finally(() => {
        this.pending = undefined;
      });
    }
    return {
      current: PANEL_BUILD,
      latest: this.latest,
      updateAvailable:
        !!this.latest &&
        newerStableVersion(this.latest.version, PANEL_BUILD.version),
      checkedAt: this.checkedAt,
      checking: !!this.pending,
      error: this.error,
      installation:
        PANEL_BUILD.channel === 'development' ? 'development' : 'release',
    };
  }
  private async refresh() {
    const abort = new AbortController();
    this.abort = abort;
    const timer = setTimeout(() => abort.abort(), 8000);
    timer.unref();
    try {
      const response = await fetch(endpoint, {
        signal: abort.signal,
        redirect: 'error',
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Tyravex-Panel-Update-Check',
          ...(this.etag ? { 'If-None-Match': this.etag } : {}),
        },
      });
      if (response.status === 304) {
        this.error = null;
        this.checkedAt = new Date().toISOString();
        return;
      }
      if (response.status === 404) {
        this.latest = null;
        this.error = null;
        this.checkedAt = new Date().toISOString();
        return;
      }
      if (!response.ok) {
        this.error =
          response.status === 403 || response.status === 429
            ? 'RATE_LIMITED'
            : 'RELEASE_UNAVAILABLE';
        this.nextCheck = Date.now() + 15 * 60 * 1000;
        return;
      }
      if (!response.body) throw new Error('Missing release body');
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > 1024 * 1024) {
            await reader.cancel();
            throw new Error('Release response too large');
          }
          chunks.push(part.value);
        }
      } finally {
        reader.releaseLock();
      }
      const value = JSON.parse(
        Buffer.concat(chunks).toString('utf8'),
      ) as Record<string, unknown>;
      const version = stableReleaseVersion(value.tag_name);
      if (
        !version ||
        value.draft === true ||
        value.prerelease === true ||
        typeof value.published_at !== 'string' ||
        !Number.isFinite(Date.parse(value.published_at))
      )
        throw new Error('Invalid stable release');
      if (this.stopped) return;
      this.latest = {
        version,
        tag: String(value.tag_name),
        publishedAt: value.published_at,
        url: `${fallback}/tag/${encodeURIComponent(String(value.tag_name))}`,
        notes: typeof value.body === 'string' ? value.body.slice(0, 20000) : '',
      };
      this.etag = response.headers.get('etag') ?? '';
      this.error = null;
      this.checkedAt = new Date().toISOString();
    } catch {
      if (!this.stopped) {
        this.error = 'RELEASE_UNAVAILABLE';
        this.nextCheck = Date.now() + 15 * 60 * 1000;
      }
    } finally {
      clearTimeout(timer);
      if (this.abort === abort) this.abort = undefined;
    }
  }
}
