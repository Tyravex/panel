import type { AgentRelease, AgentUpdateChannel } from '@shared/types';
import { comparePanelVersions } from '@/modules/panel-updates/release-selection';
import { panelUpdateVersion } from '@shared/types';

export const agentVersion = (value: unknown) => panelUpdateVersion(value);
export const newerAgent = (next: string, previous: string) =>
  comparePanelVersions(next, previous) === 1;

/** Repository URLs are derived locally, never taken from an untrusted release body. */
export function selectAgentRelease(
  raw: unknown,
  channel: AgentUpdateChannel,
): AgentRelease | null {
  const releases: AgentRelease[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const version = agentVersion(r.tag_name);
    if (
      !version ||
      r.draft === true ||
      typeof r.tag_name !== 'string' ||
      typeof r.published_at !== 'string' ||
      !Number.isFinite(Date.parse(r.published_at))
    )
      continue;
    if (
      channel === 'stable' &&
      (version.includes('-') || r.prerelease === true)
    )
      continue;
    const assets = Array.isArray(r.assets)
      ? (r.assets as { name?: unknown }[])
      : [];
    releases.push({
      version,
      tag: r.tag_name,
      publishedAt: r.published_at,
      url: `https://github.com/Tyravex/agent/releases/tag/${encodeURIComponent(r.tag_name)}`,
      notes: typeof r.body === 'string' ? r.body.slice(0, 20000) : '',
      signedPackage: ['agent-update.json', 'agent-update.sig'].every((name) =>
        assets.some((a) => a?.name === name),
      ),
    });
  }
  return (
    releases.sort(
      (a, b) => -(comparePanelVersions(a.version, b.version) ?? 0),
    )[0] ?? null
  );
}

export class AgentReleases {
  private cache?: { value: unknown; at: number; etag: string };
  private pending?: Promise<void>;
  error: string | null = null;
  private attemptedAt = 0;
  async get(channel: AgentUpdateChannel, force = false) {
    if (
      !this.pending &&
      Date.now() - this.attemptedAt >= (force ? 60000 : 6 * 3600000)
    ) {
      this.attemptedAt = Date.now();
      this.pending = this.refresh().finally(() => {
        this.pending = undefined;
      });
    }
    await this.pending;
    return this.peek(channel);
  }
  peek(channel: AgentUpdateChannel) {
    return {
      latest: selectAgentRelease(this.cache?.value, channel),
      checkedAt: this.cache ? new Date(this.cache.at).toISOString() : null,
      error: this.error,
    };
  }
  private async refresh() {
    try {
      const response = await fetch(
        'https://api.github.com/repos/Tyravex/agent/releases?per_page=100',
        {
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'Tyravex-Agent-Updates',
            ...(this.cache?.etag ? { 'If-None-Match': this.cache.etag } : {}),
          },
        },
      );
      if (response.status === 304 && this.cache) {
        this.cache.at = Date.now();
        this.error = null;
        return;
      }
      if (!response.ok || !response.body)
        throw new Error(
          response.status === 403 || response.status === 429
            ? 'RATE_LIMITED'
            : 'RELEASE_UNAVAILABLE',
        );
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
            throw new Error('RELEASE_UNAVAILABLE');
          }
          chunks.push(part.value);
        }
      } finally {
        reader.releaseLock();
      }
      const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!Array.isArray(value)) throw new Error('RELEASE_UNAVAILABLE');
      this.cache = {
        value,
        at: Date.now(),
        etag: response.headers.get('etag') ?? '',
      };
      this.error = null;
    } catch (error) {
      this.error =
        error instanceof Error && error.message === 'RATE_LIMITED'
          ? 'RATE_LIMITED'
          : 'RELEASE_UNAVAILABLE';
    }
  }
}
