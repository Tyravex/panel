// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { PluginUpdateAction } from "../../PluginUpdateAction";
import {
  PluginCatalogBadge,
  PluginCatalogCheck,
  PluginCatalogSummary,
} from "../PluginCatalogCheck";
import { PLUGIN_UPDATE_CHECK_INTERVAL } from "../usePluginCatalogUpdates";
import { pluginsApi, type PluginRecord } from "../../../api/pluginsApi";

const auth = vi.hoisted(() => ({
  permissions: ["plugin:read", "plugin:manage"],
  sessionVersion: 1,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (
    select: (state: {
      user: { id?: number; permissions: string[] };
      sessionVersion: number;
    }) => unknown,
  ) =>
    select({
      user: { id: 42, permissions: auth.permissions },
      sessionVersion: auth.sessionVersion,
    }),
}));
vi.mock("../../../api/pluginsApi", () => ({
  pluginsApi: {
    catalogUpdates: vi.fn(),
    previewCatalogUpdate: vi.fn(),
    updateFromCatalog: vi.fn(),
    previewUpdate: vi.fn(),
    updatePackage: vi.fn(),
  },
}));
const plugin = {
  id: "tyravex.language.german",
  type: "LANGUAGE",
  version: "1.0.0",
  status: "DISABLED",
} as PluginRecord;
const candidate = {
  pluginId: plugin.id,
  installedVersion: "1.0.0",
  availableVersion: "1.1.0",
  repositoryId: "official",
  repositoryName: "Tyravex",
  repositoryUrl:
    "https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json",
  isOfficial: true,
  downloadUrl:
    "https://github.com/Tyravex/tyravex-plugins/releases/download/v1.1.0/de.zip",
  sha256: "a".repeat(64),
};
const preview = {
  ...candidate,
  id: plugin.id,
  expectedUpdatedAt: "2026-11-21T10:00:00.000Z",
};
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  auth.permissions = ["plugin:read", "plugin:manage"];
  auth.sessionVersion = 1;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(pluginsApi.catalogUpdates).mockResolvedValue({
    updates: [candidate],
    errors: [],
    checkedAt: "now",
  });
  vi.mocked(pluginsApi.previewCatalogUpdate).mockResolvedValue(preview);
  vi.mocked(pluginsApi.updateFromCatalog).mockResolvedValue({
    id: plugin.id,
    version: "1.1.0",
    status: "DISABLED",
    previousVersion: "1.0.0",
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});
const mount = (updated = vi.fn()) => {
  render(
    <QueryClientProvider client={client}>
      <PluginUpdateAction plugin={plugin} onUpdated={updated} />
    </QueryClientProvider>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.update.action" }),
  );
  return updated;
};
const check = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.catalogUpdates.check" }),
  );
it("checks only on request and requires an explicit verified preview before confirmation", async () => {
  const updated = mount();
  expect(pluginsApi.catalogUpdates).not.toHaveBeenCalled();
  check();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminPlugins.catalogUpdates.preview",
    }),
  );
  expect(pluginsApi.updateFromCatalog).not.toHaveBeenCalled();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminPlugins.catalogUpdates.confirm",
    }),
  );
  await waitFor(() =>
    expect(pluginsApi.updateFromCatalog).toHaveBeenCalledWith(plugin.id, {
      repositoryId: "official",
      availableVersion: "1.1.0",
      sha256: candidate.sha256,
      expectedUpdatedAt: preview.expectedUpdatedAt,
    }),
  );
  await screen.findByText("adminPlugins.update.success");
  expect(updated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "common.close" }));
  expect(updated).toHaveBeenCalledOnce();
});
it("clears preview when a different source is selected", async () => {
  vi.mocked(pluginsApi.catalogUpdates).mockResolvedValue({
    updates: [
      candidate,
      {
        ...candidate,
        repositoryId: "community",
        repositoryName: "Community",
        isOfficial: false,
      },
    ],
    errors: [],
    checkedAt: "now",
  });
  mount();
  check();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminPlugins.catalogUpdates.preview",
    }),
  );
  await screen.findByRole("button", {
    name: "adminPlugins.catalogUpdates.confirm",
  });
  fireEvent.change(
    screen.getByLabelText("adminPlugins.catalogUpdates.source"),
    { target: { value: "community" } },
  );
  expect(
    screen.queryByRole("button", {
      name: "adminPlugins.catalogUpdates.confirm",
    }),
  ).toBeNull();
  expect(pluginsApi.updateFromCatalog).not.toHaveBeenCalled();
});
it("reports partial source failures without claiming all plugins are current", async () => {
  vi.mocked(pluginsApi.catalogUpdates).mockResolvedValue({
    updates: [],
    errors: [{ repositoryId: "official", repositoryName: "Tyravex" }],
    checkedAt: "now",
  });
  render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck />
      <PluginCatalogSummary />
    </QueryClientProvider>,
  );
  check();
  await screen.findByText(/adminPlugins.catalogUpdates.partialFailure/);
  expect(
    screen.queryByText("adminPlugins.catalogUpdates.noUpdates"),
  ).toBeNull();
});
it("requires a new preview after a stale confirmation is rejected", async () => {
  vi.mocked(pluginsApi.updateFromCatalog).mockRejectedValue({
    response: { data: { message: "PLUGIN_CATALOG_CHANGED" } },
  });
  mount();
  check();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminPlugins.catalogUpdates.preview",
    }),
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminPlugins.catalogUpdates.confirm",
    }),
  );
  await screen.findByText(
    "adminPlugins.catalogUpdates.errors.PLUGIN_CATALOG_CHANGED",
  );
  expect(
    screen.queryByRole("button", {
      name: "adminPlugins.catalogUpdates.confirm",
    }),
  ).toBeNull();
});
it("does not expose update controls to a read-only user", () => {
  auth.permissions = ["plugin:read"];
  render(
    <QueryClientProvider client={client}>
      <PluginUpdateAction plugin={plugin} />
    </QueryClientProvider>,
  );
  expect(screen.queryByRole("button")).toBeNull();
  expect(pluginsApi.catalogUpdates).not.toHaveBeenCalled();
});

it("automatically checks on entry and shows the version without downloading or installing packages", async () => {
  render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
      <PluginCatalogSummary />
      <PluginCatalogBadge id={plugin.id} version={plugin.version} />
    </QueryClientProvider>,
  );
  await screen.findByText("adminPlugins.updates.available → v1.1.0");
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledOnce();
  expect(pluginsApi.previewCatalogUpdate).not.toHaveBeenCalled();
  expect(pluginsApi.updateFromCatalog).not.toHaveBeenCalled();
  check();
  await waitFor(() =>
    expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(2),
  );
});

it("checks again when the section is reopened even while cached results are fresh", async () => {
  const first = render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(pluginsApi.catalogUpdates).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(screen.getByRole("button").hasAttribute("disabled")).toBe(false),
  );
  first.unmount();
  render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(2),
  );
});

it("polls every 15 minutes only while the section is mounted and the tab is active", async () => {
  vi.useFakeTimers();
  focusManager.setFocused(true);
  const view = render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
    </QueryClientProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledOnce();
  await act(() => vi.advanceTimersByTimeAsync(PLUGIN_UPDATE_CHECK_INTERVAL));
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(2);
  focusManager.setFocused(false);
  await act(() => vi.advanceTimersByTimeAsync(PLUGIN_UPDATE_CHECK_INTERVAL));
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(2);
  focusManager.setFocused(true);
  await act(() => vi.advanceTimersByTimeAsync(PLUGIN_UPDATE_CHECK_INTERVAL));
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(3);
  view.unmount();
  await act(() => vi.advanceTimersByTimeAsync(PLUGIN_UPDATE_CHECK_INTERVAL));
  expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(3);
});

it("does not automatically check without plugin read permission", () => {
  auth.permissions = [];
  render(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
    </QueryClientProvider>,
  );
  expect(pluginsApi.catalogUpdates).not.toHaveBeenCalled();
});
it("does not reuse the previous login's catalog results for a new session of the same account", async () => {
  const content = (
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
      <PluginCatalogBadge id={plugin.id} version={plugin.version} />
    </QueryClientProvider>
  );
  const view = render(content);
  await screen.findByText(/adminPlugins.updates.available/);
  auth.sessionVersion++;
  vi.mocked(pluginsApi.catalogUpdates).mockImplementationOnce(
    () => new Promise(() => {}),
  );
  view.rerender(
    <QueryClientProvider client={client}>
      <PluginCatalogCheck automatic />
      <PluginCatalogBadge id={plugin.id} version={plugin.version} />
    </QueryClientProvider>,
  );
  expect(screen.queryByText(/adminPlugins.updates.available/)).toBeNull();
  await waitFor(() =>
    expect(pluginsApi.catalogUpdates).toHaveBeenCalledTimes(2),
  );
});

it.each([401, 403])(
  "stops polling after an authorization error (%s)",
  async (status) => {
    vi.useFakeTimers();
    focusManager.setFocused(true);
    vi.mocked(pluginsApi.catalogUpdates).mockRejectedValue({
      response: { status },
    });
    render(
      <QueryClientProvider client={client}>
        <PluginCatalogCheck automatic />
      </QueryClientProvider>,
    );
    await act(() => vi.advanceTimersByTimeAsync(1));
    await act(() =>
      vi.advanceTimersByTimeAsync(PLUGIN_UPDATE_CHECK_INTERVAL * 2),
    );
    expect(pluginsApi.catalogUpdates).toHaveBeenCalledOnce();
  },
);
