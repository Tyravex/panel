import { DurationHistogram } from '../duration-histogram';
import { PerformanceMetricsService } from '../performance-metrics.service';

describe('Bounded performance metrics', () => {
  it('counts samples, cumulative buckets and percentile upper bounds', () => {
    const histogram = new DurationHistogram();
    for (let index = 0; index < 95; index++) histogram.observe(40);
    for (let index = 0; index < 4; index++) histogram.observe(400);
    histogram.observe(900);
    expect(histogram.snapshot()).toMatchObject({
      count: 100,
      totalMs: 6300,
      meanMs: 63,
      maxMs: 900,
      p95UpperBoundMs: 50,
      p99UpperBoundMs: 500,
    });
    expect(histogram.snapshot().buckets.slice(-1)[0].cumulative).toBe(100);
  });
  it('retains a fixed number of buckets and rejects invalid samples', () => {
    const histogram = new DurationHistogram();
    for (const value of [NaN, Infinity, -1]) histogram.observe(value);
    expect(histogram.snapshot().count).toBe(0);
    for (let index = 0; index < 10000; index++) histogram.observe(100000);
    expect(histogram.snapshot().buckets).toHaveLength(13);
    expect(histogram.snapshot()).toMatchObject({
      count: 10000,
      p95UpperBoundMs: null,
    });
  });
  it('bounds route cardinality and separates rejected requests from server errors', () => {
    const metrics = new PerformanceMetricsService();
    for (let index = 0; index < 1000; index++)
      metrics.finish(`GET /route-${index}`, 10, 200, false);
    metrics.finish('GET /route-0', 20, 403, false);
    metrics.finish('GET /route-0', 30, 503, false);
    expect(metrics.snapshot().routes.length).toBeLessThanOrEqual(129);
    expect(
      metrics.snapshot().routes.find((route) => route.route === 'GET /route-0'),
    ).toMatchObject({ count: 3, errors: 1, rejected: 1 });
    expect(metrics.snapshot().requests.count).toBe(1002);
  });
});
