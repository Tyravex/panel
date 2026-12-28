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
import { I18nextProvider } from "react-i18next";
import { createInstance } from "i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { SessionUser } from "@/shared/session/model/types";
import type { MarketplacePlugin } from "@shared/types";
import common from "@/shared/i18n/locales/en/common.json";
import { registerPluginManagementResources } from "../../../i18n/pluginManagement";
import { CatalogPluginInstallModal } from "../CatalogPluginInstallModal";
const mocks = vi.hoisted(() => ({ install: vi.fn(), success: vi.fn() }));
vi.mock("../../../api/pluginsApi", () => ({
  pluginsApi: { installFromCatalog: mocks.install },
}));
vi.mock("@/shared/ui/toast", () => ({ toast: { success: mocks.success } }));
const plugin: MarketplacePlugin = {
  id: "example.language.german",
  name: "German Language",
  description: "German translations",
  version: "1.2.14",
  type: "language",
  sha256: "a".repeat(64),
  downloadUrl:
    "https://github.com/Tyravex/tyravex-plugins/releases/download/de/plugin.zip",
};
beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({
    user: {
      id: 1,
      permissions: ["plugin:read", "plugin:manage"],
    } as SessionUser,
    sessionVersion: 1,
  });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});
async function show(value = plugin) {
  const instance = createInstance();
  await instance.init({
    lng: "en",
    resources: { en: { translation: common } },
  });
  registerPluginManagementResources(instance);
  const installed = vi.fn(),
    close = vi.fn();
  render(
    <I18nextProvider i18n={instance}>
      <CatalogPluginInstallModal
        plugin={value}
        onClose={close}
        onInstalled={installed}
      />
    </I18nextProvider>,
  );
  return { installed, close };
}
it.each(["language", "theme"])(
  "confirms a %s package with a button and prevents duplicate submissions",
  async (type) => {
    let resolve!: (value: object) => void;
    mocks.install.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { installed, close } = await show({ ...plugin, type });
    expect(screen.queryByRole("textbox")).toBeNull();
    const button = screen.getByRole("button", { name: "Install" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mocks.install).toHaveBeenCalledOnce();
    expect(mocks.install).toHaveBeenCalledWith(plugin.id, {
      version: plugin.version,
      sha256: plugin.sha256,
    });
    expect(installed).not.toHaveBeenCalled();
    await act(async () => resolve({ id: plugin.id }));
    expect(installed).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(mocks.success).toHaveBeenCalledWith("Plugin installed", {
      description: "German Language · 1.2.14",
    });
  },
);
it("keeps an unavailable package error inline without claiming installation", async () => {
  mocks.install.mockRejectedValue(new Error("Offline"));
  const { installed, close } = await show();
  fireEvent.click(screen.getByRole("button", { name: "Install" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Installation could not be completed",
  );
  expect(installed).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(mocks.success).not.toHaveBeenCalled();
});
it("asks for a repository refresh when the pinned catalog entry changes", async () => {
  mocks.install.mockRejectedValue({
    isAxiosError: true,
    response: { data: { message: "PLUGIN_CATALOG_CHANGED" } },
  });
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Install" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "catalog entry changed",
  );
});
it("does not grant installation to a read-only administrator", async () => {
  useAuthStore.setState({
    user: { id: 1, permissions: ["plugin:read"] } as SessionUser,
  });
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Install" }));
  expect(mocks.install).not.toHaveBeenCalled();
});
it("does not apply an earlier session's result to a new administrator", async () => {
  let resolve!: (value: object) => void;
  mocks.install.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const { installed, close } = await show();
  fireEvent.click(screen.getByRole("button", { name: "Install" }));
  act(() =>
    useAuthStore.setState({
      user: {
        id: 2,
        permissions: ["plugin:read", "plugin:manage"],
      } as SessionUser,
      sessionVersion: 2,
    }),
  );
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "Install" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
  await act(async () => resolve({ id: plugin.id }));
  expect(installed).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(mocks.success).not.toHaveBeenCalled();
});
