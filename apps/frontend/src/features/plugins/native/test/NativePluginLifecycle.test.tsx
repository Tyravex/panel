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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { createInstance } from "i18next";
import { SUPPORT_PLUGIN_ID } from "@/plugins/support-center/contracts";
import { USER_LAST_SEEN_PLUGIN_ID } from "@/plugins/user-last-seen/contracts";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { actor } from "@/plugins/user-last-seen/runtime/test/fixtures";
import common from "@/shared/i18n/locales/en/common.json";
import type { PluginRecord } from "../../api/pluginsApi";
import { PluginUninstallModal } from "../../components/PluginUninstallModal";
import { PluginToggleModal } from "../../components/PluginToggleModal";
import { nativePluginsApi } from "../nativePlugins";

const mock = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
  setUser: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({
  api: { post: mock.post, get: mock.get, delete: mock.delete },
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: mock.setUser }) },
}));
let client: QueryClient;
const permissions = ["plugin:read", "plugin:manage", "plugin:delete"];
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuthStore.setState({ user: actor(permissions), sessionVersion: 1 });
  mock.post.mockResolvedValue({ data: {} });
  mock.get.mockResolvedValue({ data: actor(permissions) });
});
afterEach(() => {
  cleanup();
  client.clear();
  useAuthStore.setState({ user: null });
});
const plugin = (
  id = SUPPORT_PLUGIN_ID,
  status: PluginRecord["status"] = "DISABLED",
) => ({ id, status, type: "INTEGRATION", version: "0.1.0" }) as PluginRecord;
async function show(record: PluginRecord, onChanged = vi.fn(), toggle = false) {
  const instance = createInstance();
  await instance.init({
    lng: "en",
    resources: { en: { translation: common } },
  });
  render(
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={client}>
        {toggle ? (
          <PluginToggleModal
            plugin={record}
            onChanged={onChanged}
            onClose={vi.fn()}
          />
        ) : (
          <PluginUninstallModal
            plugin={record}
            onChanged={onChanged}
            onClose={vi.fn()}
          />
        )}
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
function confirm(id = SUPPORT_PLUGIN_ID) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
}
it.each([SUPPORT_PLUGIN_ID, USER_LAST_SEEN_PLUGIN_ID])(
  "uninstalls %s using the native endpoint, preserving data by default",
  async (id) => {
    const changed = vi.fn();
    await show(plugin(id), changed);
    expect(screen.getByRole("checkbox").getAttribute("checked")).toBeNull();
    confirm(id);
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(mock.post).toHaveBeenCalledWith(
      `/admin/local-plugins/${id}/uninstall`,
      { confirmation: id, deleteData: false },
    );
    expect(mock.delete).not.toHaveBeenCalled();
    expect(mock.get).toHaveBeenCalledWith("/auth/me");
  },
);
it("requires disabled status even if a dialog is opened directly", async () => {
  await show(plugin(SUPPORT_PLUGIN_ID, "INSTALLED"));
  expect(
    screen.getByText("Disable the plugin before uninstalling it."),
  ).toBeTruthy();
  confirm();
  expect(mock.post).not.toHaveBeenCalled();
});
it("deletes native data only after explicit selection and identifier confirmation", async () => {
  await show(plugin());
  fireEvent.click(screen.getByRole("checkbox"));
  expect(mock.post).not.toHaveBeenCalled();
  confirm();
  await waitFor(() =>
    expect(mock.post).toHaveBeenCalledWith(
      `/admin/local-plugins/${SUPPORT_PLUGIN_ID}/uninstall`,
      { confirmation: SUPPORT_PLUGIN_ID, deleteData: true },
    ),
  );
});
it("does not grant native deletion through manage permission", async () => {
  useAuthStore.setState({ user: actor(["plugin:read", "plugin:manage"]) });
  await show(plugin());
  confirm();
  expect(mock.post).not.toHaveBeenCalled();
});
it("ignores a previous session's response and resets busy state for a new session", async () => {
  let resolve!: (value: { data: object }) => void;
  mock.post.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const changed = vi.fn();
  await show(plugin(), changed);
  confirm();
  act(() =>
    useAuthStore.setState({
      user: { ...actor(permissions), id: 2 },
      sessionVersion: 2,
    }),
  );
  await waitFor(() =>
    expect((screen.getByRole("textbox") as HTMLInputElement).disabled).toBe(
      false,
    ),
  );
  await act(async () => {
    resolve({ data: {} });
  });
  expect(mock.get).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
});
it("refreshes native effective permissions immediately after enabling from the shared dialog", async () => {
  const changed = vi.fn();
  mock.get.mockResolvedValue({
    data: actor([...permissions, "user-last-seen:read"]),
  });
  await show(plugin(USER_LAST_SEEN_PLUGIN_ID), changed, true);
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.actions.enable" }),
  );
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  expect(mock.post).toHaveBeenCalledWith(
    `/admin/plugins/${USER_LAST_SEEN_PLUGIN_ID}/enable`,
  );
  expect(useAuthStore.getState().user?.permissions).toContain(
    "user-last-seen:read",
  );
});
it("installs a native package using identifier confirmation rather than the ZIP endpoint", async () => {
  await nativePluginsApi.install(
    USER_LAST_SEEN_PLUGIN_ID,
    USER_LAST_SEEN_PLUGIN_ID,
  );
  expect(mock.post).toHaveBeenCalledWith(
    `/admin/local-plugins/${USER_LAST_SEEN_PLUGIN_ID}/install`,
    { confirmation: USER_LAST_SEEN_PLUGIN_ID },
    { timeout: 90_000 },
  );
});
it("refreshes the installed inventory after a successful uninstall even when auth refresh fails", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  mock.get.mockRejectedValue(new Error("Offline"));
  const changed = vi.fn();
  await show(plugin(), changed);
  confirm();
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  await waitFor(() => expect(log).toHaveBeenCalled());
  expect(screen.queryByRole("alert")).toBeNull();
  log.mockRestore();
});
it("does not refresh or notify a new session after an in-flight toggle completes", async () => {
  let resolve!: (value: { data: object }) => void;
  mock.post.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const changed = vi.fn();
  await show(plugin(USER_LAST_SEEN_PLUGIN_ID), changed, true);
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.actions.enable" }),
  );
  act(() =>
    useAuthStore.setState({
      user: { ...actor(permissions), id: 2 },
      sessionVersion: 2,
    }),
  );
  await act(async () => {
    resolve({ data: {} });
  });
  expect(changed).not.toHaveBeenCalled();
  expect(mock.get).not.toHaveBeenCalled();
});
