import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
  Optional,
} from '@nestjs/common';
import type { PanelReleaseStatus, PanelUpdateSettings } from '@shared/types';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PANEL_BUILD } from './panel-build';
import { comparePanelVersions, selectPanelRelease } from './release-selection';
import { PanelUpdateHistoryService } from './panel-update-history.service';
import { PanelUpdateHostChannel } from './execution/host-channel';

@Injectable()
export class PanelReleasesService implements OnModuleInit, OnModuleDestroy {
  private latest: PanelReleaseStatus['latest'] = null;
  private checkedAt: string | null = null;
  private etag = '';
  private nextCheck = 0;
  private lastAttempt = 0;
  private pending?: Promise<void>;
  private error: PanelReleaseStatus['error'] = null;
  private stopped = false;
  private abort?: AbortController;
  private timer?: NodeJS.Timeout;
  private policyKey = '';
  private generation = 0;
  private intervalHours = 0;

  constructor(
    private readonly configuration: ConfigurationRepository,
    private readonly history: PanelUpdateHistoryService,
    @Optional() private readonly host?: PanelUpdateHostChannel,
  ) {}
  onModuleInit() {
    // Checking continues without an open admin browser. No installation runs here.
    this.timer = setInterval(() => {
      void this.get().catch(() => undefined);
    }, 60_000);
    this.timer.unref();
    void this.get().catch(() => undefined);
  }
  async onModuleDestroy() {
    this.stopped = true;
    this.abort?.abort();
    if (this.timer) clearInterval(this.timer);
    await this.pending;
  }
  async get(force = false): Promise<PanelReleaseStatus> {
    const policy = (await this.configuration.read('updates')).value;
    if (this.stopped) return this.status(policy);
    const key = `${policy.channel}:${policy.pinnedVersion ?? ''}`;
    if (key !== this.policyKey) {
      this.generation++;
      this.abort?.abort();
      this.pending = undefined;
      this.latest = null;
      this.checkedAt = null;
      this.error = null;
      this.etag = '';
      this.nextCheck = 0;
      this.lastAttempt = 0;
      this.policyKey = key;
    }
    if (this.intervalHours !== policy.checkIntervalHours) {
      this.intervalHours = policy.checkIntervalHours;
      this.nextCheck = this.lastAttempt
        ? this.lastAttempt + policy.checkIntervalHours * 3600000
        : 0;
    }
    if (
      !this.pending &&
      ((policy.automaticChecks && Date.now() >= this.nextCheck) ||
        (force && Date.now() - this.lastAttempt >= 60_000))
    ) {
      this.lastAttempt = Date.now();
      this.nextCheck = Date.now() + policy.checkIntervalHours * 3600000;
      const generation = this.generation;
      const request = this.refresh(policy, generation).finally(() => {
        if (this.pending === request) this.pending = undefined;
      });
      this.pending = request;
    }
    return this.status(policy);
  }
  private status(policy: PanelUpdateSettings): PanelReleaseStatus {
    const newer =
      !!this.latest &&
      comparePanelVersions(this.latest.version, PANEL_BUILD.version) === 1;
    const eligibility =
      PANEL_BUILD.channel === 'development'
        ? 'DEVELOPMENT'
        : policy.pinnedVersion && (!this.latest || !newer)
          ? 'PINNED'
          : this.latest && policy.ignoredVersions.includes(this.latest.version)
            ? 'IGNORED'
            : newer
              ? 'AVAILABLE'
              : 'CURRENT';
    return {
      current: PANEL_BUILD,
      latest: this.latest,
      updateAvailable: eligibility === 'AVAILABLE',
      checkedAt: this.checkedAt,
      checking: !!this.pending,
      error: this.error,
      installation:
        PANEL_BUILD.channel === 'development' ? 'development' : 'release',
      policy,
      eligibility,
      executor:
        PANEL_BUILD.channel === 'development'
          ? { available: false, reason: 'DEVELOPMENT' }
          : (this.host?.status() ?? {
              available: false,
              reason: 'EXECUTOR_NOT_CONFIGURED',
            }),
    };
  }
  private async refresh(policy: PanelUpdateSettings, generation: number) {
    const abort = new AbortController();
    this.abort = abort;
    const timer = setTimeout(() => abort.abort(), 8000);
    timer.unref();
    const active = () => !this.stopped && generation === this.generation;
    let failure: PanelReleaseStatus['error'] = 'RELEASE_UNAVAILABLE';
    try {
      const endpoint =
        policy.channel === 'testing' || policy.pinnedVersion
          ? 'https://api.github.com/repos/Tyravex/panel/releases?per_page=100'
          : 'https://api.github.com/repos/Tyravex/panel/releases/latest';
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
      if (!active()) return;
      if (response.status === 304) {
        this.error = null;
        this.checkedAt = new Date().toISOString();
      } else if (response.status === 404) {
        this.latest = null;
        this.etag = '';
        this.error = null;
        this.checkedAt = new Date().toISOString();
      } else {
        if (!response.ok) {
          failure =
            response.status === 403 || response.status === 429
              ? 'RATE_LIMITED'
              : 'RELEASE_UNAVAILABLE';
          throw new Error('Release unavailable');
        }
        if (!response.body) throw new Error('Missing release body');
        const reader = response.body.getReader(),
          chunks: Uint8Array[] = [];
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
        const value: unknown = JSON.parse(
          Buffer.concat(chunks).toString('utf8'),
        );
        const list = policy.channel === 'testing' || !!policy.pinnedVersion;
        if (list && !Array.isArray(value))
          throw new Error('Invalid release list');
        const selected = selectPanelRelease(value, policy);
        if (!list && !selected) throw new Error('Invalid stable release');
        if (!active()) return;
        this.latest = selected;
        this.etag = response.headers.get('etag') ?? '';
        this.error = null;
        this.checkedAt = new Date().toISOString();
      }
    } catch {
      if (!active()) return;
      this.error = failure;
      this.nextCheck = Date.now() + 15 * 60 * 1000;
    } finally {
      clearTimeout(timer);
      if (this.abort === abort) this.abort = undefined;
    }
    if (active())
      await this.history.record({
        result: this.error ? 'FAILED' : 'SUCCESS',
        channel: policy.channel,
        version: this.latest?.version ?? null,
        error: this.error,
      });
  }
}
