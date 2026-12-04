import { expect, it } from "vitest";
import type { ServiceCardMetrics } from "@shared/types";
import {
  cardProcessReading,
  cardResourceTimestamp,
  mergeCardReadings,
} from "../cardReadings";

const now = Date.parse("2026-11-30T12:00:00Z");
const reading = (id = "one", age = 0): ServiceCardMetrics => ({
  serviceId: id,
  availability: "available",
  running: true,
  memoryBytes: 1,
  cpuPercent: 1,
  diskBytes: 1,
  measuredAt: new Date(now - age).toISOString(),
  observedAt: new Date(now).toISOString(),
});
const unavailable = (id = "one"): ServiceCardMetrics => ({
  ...reading(id),
  availability: "unavailable",
  running: null,
  measuredAt: null,
  observedAt: null,
});
it("keeps status observations independent from old resource samples", () => {
  const result = mergeCardReadings(
    [],
    [reading("one", 29000), reading("two")],
    now,
  );
  expect(result.map((row) => cardProcessReading(row)?.running)).toEqual([
    true,
    true,
  ]);
  expect(cardResourceTimestamp(result[0])).toBe(now - 29000);
  expect(cardResourceTimestamp(result[1])).toBe(now);
});
it("keeps a recent confirmed state through temporary unavailability without extending its lifetime", () => {
  const initial = mergeCardReadings([], [reading()], now);
  const temporary = mergeCardReadings(initial, [unavailable()], now + 15000);
  expect(cardProcessReading(temporary[0])).toEqual({
    running: true,
    observedAt: new Date(now).toISOString(),
  });
  expect(cardResourceTimestamp(temporary[0])).toBe(0);
  const expired = mergeCardReadings(temporary, [unavailable()], now + 30001);
  expect(cardProcessReading(expired[0])).toBeUndefined();
  expect(
    cardProcessReading(
      mergeCardReadings(expired, [unavailable()], now + 45000)[0],
    ),
  ).toBeUndefined();
});
it("clears the previous state immediately when the agent explicitly disconnects", () => {
  const initial = mergeCardReadings([], [reading()], now);
  const offline = mergeCardReadings(
    initial,
    [{ ...unavailable(), availability: "agent-offline" }],
    now + 1000,
  );
  expect(cardProcessReading(offline[0])).toBeUndefined();
  expect(
    cardProcessReading(
      mergeCardReadings(offline, [unavailable()], now + 2000)[0],
    ),
  ).toBeUndefined();
});
it("does not resurrect older cached runtime state after a newer Minecraft stop observation", () => {
  const stopped = {
    ...reading(),
    minecraft: {
      icon: null,
      players: {
        state: "stopped" as const,
        online: 0,
        max: 20,
        measuredAt: new Date(now + 1000).toISOString(),
      },
    },
  };
  const latest = mergeCardReadings([], [stopped], now + 1000);
  const cached = mergeCardReadings(latest, [reading()], now + 15000);
  expect(cardProcessReading(cached[0])).toEqual({
    running: false,
    observedAt: new Date(now + 1000).toISOString(),
  });
});
it("rejects expired and future observations and never transfers state between services", () => {
  expect(
    cardProcessReading(mergeCardReadings([], [reading()], now + 30001)[0]),
  ).toBeUndefined();
  expect(
    cardProcessReading(
      mergeCardReadings(
        [],
        [{ ...reading(), observedAt: new Date(now + 60000).toISOString() }],
        now,
      )[0],
    ),
  ).toBeUndefined();
  expect(
    cardProcessReading(
      mergeCardReadings(
        mergeCardReadings([], [reading()], now),
        [unavailable("other")],
        now + 1000,
      )[0],
    ),
  ).toBeUndefined();
});
it("supports legacy timestamps but respects explicitly unavailable process observations", () => {
  const legacy = { ...reading() };
  delete legacy.observedAt;
  expect(cardProcessReading(legacy)?.running).toBe(true);
  expect(
    cardProcessReading({ ...reading(), observedAt: null }),
  ).toBeUndefined();
});
