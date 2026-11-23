import { Injectable } from '@nestjs/common';
import { DurationHistogram } from './duration-histogram';

type RouteMetrics = {
  duration: DurationHistogram;
  errors: number;
  rejected: number;
  aborted: number;
};

@Injectable()
export class PerformanceMetricsService {
  readonly startedAt = new Date().toISOString();
  private activeRequests = 0;
  private readonly requests = new DurationHistogram();
  private readonly routes = new Map<string, RouteMetrics>();

  begin(): void {
    this.activeRequests++;
  }

  finish(
    route: string,
    durationMs: number,
    status: number,
    aborted: boolean,
  ): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    this.requests.observe(durationMs);
    // Route templates come from Express, never from an untrusted request URL.
    const key =
      this.routes.has(route) || this.routes.size < 128 ? route : 'OTHER';
    let metrics = this.routes.get(key);
    if (!metrics) {
      metrics = {
        duration: new DurationHistogram(),
        errors: 0,
        rejected: 0,
        aborted: 0,
      };
      this.routes.set(key, metrics);
    }
    metrics.duration.observe(durationMs);
    if (status >= 500) metrics.errors++;
    else if (status >= 400) metrics.rejected++;
    if (aborted) metrics.aborted++;
  }

  snapshot() {
    return {
      startedAt: this.startedAt,
      activeRequests: this.activeRequests,
      requests: this.requests.snapshot(),
      routes: [...this.routes].map(([route, metrics]) => ({
        route,
        ...metrics.duration.snapshot(),
        errors: metrics.errors,
        rejected: metrics.rejected,
        aborted: metrics.aborted,
      })),
    };
  }
}
