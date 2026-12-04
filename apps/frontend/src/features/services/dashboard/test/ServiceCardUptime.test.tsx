// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ServiceCardMetrics } from "@shared/types";
import { ServiceCardUptime } from "../components/ServiceCardUptime";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { count?: number }) =>
      values?.count !== undefined
        ? `${values.count} ${key.split(".").pop()}`
        : key,
  }),
}));
afterEach(cleanup);
const metrics: ServiceCardMetrics = {
  serviceId: "one",
  availability: "available",
  running: true,
  memoryBytes: 0,
  cpuPercent: 0,
  diskBytes: 0,
  measuredAt: "2026-11-29T12:00:00Z",
  observedAt: "2026-11-29T12:00:00Z",
  startedAt: "2026-11-27T09:15:00Z",
};
it("uses observed container start time rather than installation date", () => {
  render(<ServiceCardUptime metrics={metrics} state="running" />);
  expect(
    screen.getByText("2 uptimeDays 2 uptimeHours 45 uptimeMinutes"),
  ).toBeTruthy();
});
it.each(["stopped", "unknown", "starting", "restarting"] as const)(
  "does not display running uptime for %s",
  (state) => {
    render(<ServiceCardUptime metrics={metrics} state={state} />);
    expect(screen.getByText("—")).toBeTruthy();
  },
);
