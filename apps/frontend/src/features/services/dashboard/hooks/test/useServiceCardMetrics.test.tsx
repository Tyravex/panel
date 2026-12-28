// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import type { ServiceCardMetrics, ServiceSummary } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useServiceCardMetrics } from "../useServiceCardMetrics";
import { useServiceCardState } from "../useServiceCardState";
import { ServiceCardState } from "../../components/ServiceCardState";

const mocks = vi.hoisted(() => ({ metrics: vi.fn() }));
vi.mock("../../api/serviceDashboard.api", () => ({
  serviceDashboardApi: { metrics: mocks.metrics },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const service: ServiceSummary = {
  id: "one",
  name: "One",
  userId: 7,
  categoryId: "bot",
  category: { key: "discord", name: "Discord" },
  installStatus: "INSTALLED",
  memoryMb: 512,
  cpuPercent: 100,
  diskMb: 1024,
  egg: null,
  createdAt: "",
  updatedAt: "",
};
const metric = (running: boolean): ServiceCardMetrics => ({
  serviceId: "one",
  availability: "available",
  running,
  memoryBytes: 0,
  cpuPercent: 0,
  diskBytes: 0,
  measuredAt: new Date().toISOString(),
  observedAt: new Date().toISOString(),
});
const clients: QueryClient[] = [];
beforeEach(() => {
  mocks.metrics.mockReset();
  useAuthStore.setState({ sessionVersion: 0 });
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
});
function View({ owner = 7 }: { owner?: number }) {
  const query = useServiceCardMetrics([service], owner);
  const status = useServiceCardState(query.data?.[0]);
  return (
    <>
      <ServiceCardState
        state={status.state}
        checking={
          query.initialLoading &&
          !status.operation &&
          status.state === "unknown"
        }
        refreshing={query.isFetching && !query.initialLoading}
      />
      <button onClick={() => void query.refetch()}>Refresh</button>
    </>
  );
}
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });
  clients.push(client);
  const view = render(
    <QueryClientProvider client={client}>
      <View />
    </QueryClientProvider>,
  );
  return {
    ...view,
    changeOwner: (owner: number) =>
      view.rerender(
        <QueryClientProvider client={client}>
          <View owner={owner} />
        </QueryClientProvider>,
      ),
  };
}
it("polls briefly for optional presentation and returns to the normal interval after completion", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  try {
    mocks.metrics
      .mockResolvedValueOnce([
        {
          ...metric(true),
          minecraft: { players: null, icon: null, refreshing: true },
        },
      ])
      .mockResolvedValue([
        {
          ...metric(true),
          minecraft: { players: null, icon: null, refreshing: false },
        },
      ]);
    show();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(mocks.metrics).toHaveBeenCalledTimes(1);
    expect(screen.getByText("services.power.states.running")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mocks.metrics).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("services.power.states.unknown")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mocks.metrics).toHaveBeenCalledTimes(2);
  } finally {
    cleanup();
    clients.forEach((client) => client.clear());
    focusManager.setFocused(undefined);
    vi.useRealTimers();
  }
});
it("checks the initial state and keeps the confirmed state throughout a background refresh", async () => {
  let first!: (value: ServiceCardMetrics[]) => void,
    next!: (value: ServiceCardMetrics[]) => void;
  mocks.metrics
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          first = resolve;
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          next = resolve;
        }),
    );
  show();
  expect(screen.getByText("dashboard.cards.checking")).toBeTruthy();
  expect(screen.queryByText("services.power.states.unknown")).toBeNull();
  await waitFor(() => expect(mocks.metrics).toHaveBeenCalledTimes(1));
  await act(async () => first([metric(true)]));
  await screen.findByText("services.power.states.running");
  fireEvent.click(screen.getByText("Refresh"));
  await waitFor(() => expect(mocks.metrics).toHaveBeenCalledTimes(2));
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
  expect(screen.queryByText("services.power.states.unknown")).toBeNull();
  await act(async () => next([metric(false)]));
  await screen.findByText("services.power.states.stopped");
});
it("keeps recent data after a refetch error and clears it when the account scope changes", async () => {
  let next!: (value: ServiceCardMetrics[]) => void;
  mocks.metrics
    .mockResolvedValueOnce([metric(true)])
    .mockRejectedValueOnce(new Error("temporary timeout"))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          next = resolve;
        }),
    );
  const view = show();
  await screen.findByText("services.power.states.running");
  fireEvent.click(screen.getByText("Refresh"));
  await waitFor(() => expect(mocks.metrics).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(screen.queryByLabelText("dashboard.cards.refreshing")).toBeNull(),
  );
  expect(screen.getByText("services.power.states.running")).toBeTruthy();
  view.changeOwner(8);
  expect(screen.getByText("dashboard.cards.checking")).toBeTruthy();
  expect(screen.queryByText("services.power.states.running")).toBeNull();
  await waitFor(() => expect(mocks.metrics).toHaveBeenCalledTimes(3));
  await act(async () =>
    next([
      {
        ...metric(false),
        availability: "unavailable",
        running: null,
        observedAt: null,
        measuredAt: null,
      },
    ]),
  );
  await screen.findByText("services.power.states.unknown");
});
