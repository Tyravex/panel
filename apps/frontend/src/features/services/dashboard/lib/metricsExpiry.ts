import type { ServiceCardMetrics } from "@shared/types";

/** Cached responses must not extend the lifetime of the agent's original reading. */
export function metricsExpiry(
  updatedAt: number,
  metrics: readonly ServiceCardMetrics[] = [],
): number {
  return metrics.reduce((expires, reading) => {
    const measuredAt =
      reading.availability === "available" && reading.measuredAt
        ? Date.parse(reading.measuredAt)
        : Number.NaN;
    return Number.isFinite(measuredAt)
      ? Math.min(expires, measuredAt + 30000)
      : expires;
  }, updatedAt + 30000);
}
