// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { AgentInventory } from "../AgentInventory";
import { getAgentInventory } from "../api/agentInventoryApi";
import type { AgentUpdateInventory } from "@shared/types";

vi.mock("../api/agentInventoryApi", () => ({ getAgentInventory: vi.fn() }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 1, permissions: ["node:read"] }, sessionVersion: 0 }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const data: AgentUpdateInventory = {
  page: 1,
  pageSize: 25,
  total: 26,
  releaseError: false,
  items: [
    {
      id: "node-1",
      name: "Test node",
      currentVersion: "1.0.0",
      latestVersion: "1.0.1",
      connected: true,
      workerConnected: false,
      channel: "stable",
      updateAvailable: true,
      operation: null,
    },
  ],
};
function show() {
  return render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AgentInventory />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("opens shared node updates, reports worker readiness and requests the next page", async () => {
  vi.mocked(getAgentInventory).mockResolvedValue(data);
  show();
  expect(
    (await screen.findByRole("link", { name: "Test node" })).getAttribute(
      "href",
    ),
  ).toBe("/admin/updates/agents/node-1");
  expect(screen.getByText("adminNodes.updates.workerOffline")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "adminNodes.updates.inventory.next" }),
  );
  await waitFor(() =>
    expect(getAgentInventory).toHaveBeenLastCalledWith(
      2,
      "",
      expect.any(AbortSignal),
    ),
  );
});
it("submits bounded search and does not display a fabricated current version", async () => {
  vi.mocked(getAgentInventory).mockResolvedValue({
    ...data,
    total: 1,
    items: [{ ...data.items[0], currentVersion: null }],
  });
  show();
  await screen.findByText("Test node");
  expect(screen.getByText("adminNodes.updates.unknown")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Windows" },
  });
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  await waitFor(() =>
    expect(getAgentInventory).toHaveBeenLastCalledWith(
      1,
      "Windows",
      expect.any(AbortSignal),
    ),
  );
});
it("shows a recoverable error instead of an empty successful list", async () => {
  vi.mocked(getAgentInventory).mockRejectedValue(new Error("unavailable"));
  show();
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByText("adminNodes.updates.inventory.empty")).toBeNull();
});
