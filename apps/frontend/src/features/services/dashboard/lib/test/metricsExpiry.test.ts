import { expect, it } from "vitest";
import type { ServiceCardMetrics } from "@shared/types";
import { metricsExpiry } from "../metricsExpiry";

const now = Date.parse("2026-11-27T12:00:00Z");
const reading = (age: number): ServiceCardMetrics => ({
  serviceId: "service-1",
  availability: "available",
  running: true,
  memoryBytes: 1,
  cpuPercent: 1,
  diskBytes: null,
  measuredAt: new Date(now - age).toISOString(),
});
it("expires cached readings from their original measurement rather than response time", () => {
  expect(metricsExpiry(now, [reading(20000)])).toBe(now + 10000);
  expect(metricsExpiry(now, [reading(40000)])).toBeLessThan(now);
});
it("bounds future clock skew and uses the oldest available reading", () => {
  expect(metricsExpiry(now, [reading(-60000)])).toBe(now + 30000);
  expect(metricsExpiry(now, [reading(5000), reading(25000)])).toBe(now + 5000);
});
it("handles missing and unavailable readings without inventing measurement times", () => {
  expect(metricsExpiry(now)).toBe(now + 30000);
  expect(
    metricsExpiry(now, [
      { ...reading(60000), availability: "agent-offline", measuredAt: null },
    ]),
  ).toBe(now + 30000);
});
