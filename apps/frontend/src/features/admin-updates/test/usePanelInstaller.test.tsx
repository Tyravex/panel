// @vitest-environment jsdom
import type { PropsWithChildren } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import type { PanelUpdateInstallation } from "@shared/types";
import { usePanelInstaller } from "../hooks/usePanelInstaller";
import { panelUpdatesApi } from "../api/panelUpdates.api";
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({
      user: { id: 1, permissions: ["settings:read"] },
      sessionVersion: 1,
    }),
}));
vi.mock("../api/panelUpdates.api", () => ({
  panelUpdatesApi: { installer: vi.fn() },
}));
const row: PanelUpdateInstallation = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  operation: "INSTALL",
  version: "1.0.1",
  phase: "STARTING",
  status: "RUNNING",
  progress: 71,
  completedStages: ["download", "verify", "backup", "install", "migrate"],
  error: null,
  plan: null,
  createdAt: new Date().toISOString(),
  finishedAt: null,
};
const clients: QueryClient[] = [];
function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
});
it("resumes saved installation after reload, tolerates an outage and waits for authenticated health proof", async () => {
  const api = vi.mocked(panelUpdatesApi.installer);
  api.mockResolvedValue({
    executor: { available: true, reason: "READY" },
    operations: [row],
  });
  const first = renderHook(usePanelInstaller, { wrapper: wrapper() });
  await waitFor(() =>
    expect(first.result.current.data?.operations[0].id).toBe(row.id),
  );
  first.unmount();
  api.mockRejectedValue(new AxiosError("Network Error"));
  const resumed = renderHook(usePanelInstaller, { wrapper: wrapper() });
  await waitFor(() => expect(resumed.result.current.reconnecting).toBe(true));
  expect(resumed.result.current.data?.operations[0].id).toBe(row.id);
  expect(resumed.result.current.data?.operations[0].healthVerified).toBe(false);
  api.mockResolvedValue({
    executor: { available: true, reason: "READY" },
    operations: [
      { ...row, phase: "SUCCEEDED", status: "SUCCEEDED", healthVerified: true },
    ],
  });
  await act(async () => {
    await resumed.result.current.refetch();
  });
  await waitFor(() => expect(resumed.result.current.reconnecting).toBe(false));
  expect(resumed.result.current.data?.operations[0].healthVerified).toBe(true);
});
