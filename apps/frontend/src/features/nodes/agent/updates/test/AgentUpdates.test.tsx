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
import { AgentUpdates } from "../AgentUpdates";
import { agentUpdatesApi } from "../api/agentUpdatesApi";
import type { NodeAgentUpdates } from "@shared/types";
const state = vi.hoisted(() => ({
  user: { id: 1, permissions: ["node:read", "node:manage", "system:manage"] },
  sessionVersion: 0,
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: Object.assign(
    (selector: (value: typeof state) => unknown) => selector(state),
    { getState: () => state },
  ),
}));
vi.mock("../api/agentUpdatesApi", () => ({
  agentUpdatesApi: {
    get: vi.fn(),
    check: vi.fn(),
    settings: vi.fn(),
    plan: vi.fn(),
    install: vi.fn(),
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const data: NodeAgentUpdates = {
  nodeId: "node",
  currentVersion: "1.0.0",
  connected: true,
  workerConnected: true,
  platform: "linux/amd64",
  channel: "stable",
  automaticChecks: true,
  notifyUpdates: true,
  latest: {
    version: "1.0.1",
    tag: "v1.0.1",
    publishedAt: "2026-12-28T08:00:00Z",
    notes: "Release notes",
    url: "https://github.com/Tyravex/agent/releases/tag/v1.0.1",
    signedPackage: true,
  },
  checkedAt: null,
  error: null,
  updateAvailable: true,
  operations: [],
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  state.user.permissions = ["node:read", "node:manage", "system:manage"];
});
function show() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AgentUpdates nodeId="node" />
    </QueryClientProvider>,
  );
}
it("shows versions without exposing install controls to node readers", async () => {
  state.user.permissions = ["node:read"];
  vi.mocked(agentUpdatesApi.get).mockResolvedValue(data);
  show();
  expect(await screen.findByText("1.0.1")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "adminNodes.updates.plan" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "adminNodes.updates.check" }),
  ).toBeNull();
});
it("explains worker activation and prevents an installation with unsigned assets", async () => {
  vi.mocked(agentUpdatesApi.get).mockResolvedValue({
    ...data,
    workerConnected: false,
    latest: { ...data.latest!, signedPackage: false },
  });
  show();
  expect(
    await screen.findByText("adminNodes.updates.activationHelp"),
  ).toBeTruthy();
  expect(screen.getByText("adminNodes.updates.packageMissing")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "adminNodes.updates.plan" })
      .hasAttribute("disabled"),
  ).toBe(true);
});
it("requires a reviewed plan and a password before requesting installation", async () => {
  vi.mocked(agentUpdatesApi.get).mockResolvedValue(data);
  vi.mocked(agentUpdatesApi.plan).mockResolvedValue({
    nodeId: "node",
    version: "1.0.1",
    previousVersion: "1.0.0",
    platform: "linux/amd64",
    releaseUrl: data.latest!.url,
    token: "review-token",
    expiresAt: new Date(Date.now() + 600000).toISOString(),
  });
  vi.mocked(agentUpdatesApi.install).mockResolvedValue({});
  show();
  fireEvent.click(
    await screen.findByRole("button", { name: "adminNodes.updates.plan" }),
  );
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "adminNodes.updates.install" })
      .hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("adminNodes.updates.password"), {
    target: { value: "test-only-password" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminNodes.updates.install" }),
  );
  await waitFor(() =>
    expect(agentUpdatesApi.install).toHaveBeenCalledWith(
      "node",
      "review-token",
      "test-only-password",
    ),
  );
});
it("preserves unknown outcomes as a blocked operation after refresh", async () => {
  vi.mocked(agentUpdatesApi.get).mockResolvedValue({
    ...data,
    operations: [
      {
        id: "operation",
        nodeId: "node",
        version: "1.0.1",
        previousVersion: "1.0.0",
        status: "UNKNOWN",
        phase: "RESTARTING",
        progress: 75,
        errorCode: "WORKER_DISCONNECTED",
        events: [],
        createdAt: "2026-12-28T08:00:00Z",
        finishedAt: null,
      },
    ],
  });
  show();
  expect(
    await screen.findByText("adminNodes.updates.unknownHelp"),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "adminNodes.updates.plan" })
      .hasAttribute("disabled"),
  ).toBe(true);
});
