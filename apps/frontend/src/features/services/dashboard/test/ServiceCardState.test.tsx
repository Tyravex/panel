// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import type { ServiceCardReading } from "../lib/cardReadings";
import { useServiceCardState } from "../hooks/useServiceCardState";
import { ServiceCardState } from "../components/ServiceCardState";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const now = Date.parse("2026-11-30T12:00:00Z");
const metric = (
  id: string,
  statusAge = 0,
  resourceAge = 0,
): ServiceCardReading => ({
  serviceId: id,
  availability: "available",
  running: true,
  memoryBytes: 1,
  cpuPercent: 1,
  diskBytes: 1,
  measuredAt: new Date(now - resourceAge).toISOString(),
  observedAt: new Date(now - statusAge).toISOString(),
});
function Card({ reading }: { reading: ServiceCardReading }) {
  const state = useServiceCardState(reading);
  return (
    <div data-testid={reading.serviceId}>
      <ServiceCardState
        state={state.state}
        checking={false}
        refreshing={false}
      />
      <span>
        {state.resourcesFresh ? "resources-current" : "resources-expired"}
      </span>
    </div>
  );
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("expires each service's process state independently", () => {
  render(
    <>
      <Card reading={metric("old", 29000)} />
      <Card reading={metric("current")} />
    </>,
  );
  act(() => vi.advanceTimersByTime(1001));
  expect(
    within(screen.getByTestId("old")).getByText(
      "services.power.states.unknown",
    ),
  ).toBeTruthy();
  expect(
    within(screen.getByTestId("current")).getByText(
      "services.power.states.running",
    ),
  ).toBeTruthy();
});
it("does not change a current process state when its resource measurements expire", () => {
  render(<Card reading={metric("one", 0, 29000)} />);
  act(() => vi.advanceTimersByTime(1001));
  expect(screen.getByText("resources-expired")).toBeTruthy();
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
});
