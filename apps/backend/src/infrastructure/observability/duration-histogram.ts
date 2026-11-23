const bounds = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 15000, 60000];

/** Fixed buckets keep memory usage independent of traffic and uptime. */
export class DurationHistogram {
  private readonly counts = Array<number>(bounds.length + 1).fill(0);
  private count = 0;
  private totalMs = 0;
  private maxMs = 0;

  observe(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs < 0) return;
    const index = bounds.findIndex((bound) => durationMs <= bound);
    this.counts[index < 0 ? bounds.length : index]++;
    this.count++;
    this.totalMs += durationMs;
    this.maxMs = Math.max(this.maxMs, durationMs);
  }

  snapshot() {
    let cumulative = 0;
    const buckets = this.counts.map((count, index) => {
      cumulative += count;
      return { upperBoundMs: bounds[index] ?? null, count, cumulative };
    });
    const percentile = (quantile: number) =>
      this.count
        ? (buckets.find(
            (bucket) => bucket.cumulative >= Math.ceil(this.count * quantile),
          )?.upperBoundMs ?? null)
        : null;
    return {
      count: this.count,
      totalMs: this.totalMs,
      maxMs: this.maxMs,
      meanMs: this.count ? this.totalMs / this.count : 0,
      p95UpperBoundMs: percentile(0.95),
      p99UpperBoundMs: percentile(0.99),
      buckets,
    };
  }
}
