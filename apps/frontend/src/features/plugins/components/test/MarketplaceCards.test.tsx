// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import type {
  FunctionalPluginManifest,
  NativeMarketplacePlugin,
  NativePluginInventoryEntry,
  MarketplacePlugin,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { SessionUser } from "@/shared/session/model/types";
import { getBundledFrontendPlugin } from "../../sdk/registry";
import { nativePluginsApi } from "../../native/nativePlugins";
import { NativeMarketplacePluginCard } from "../NativeMarketplacePluginCard";
import { registerPluginManagementResources } from "../../i18n/pluginManagement";
import { pluginsApi } from "../../api/pluginsApi";
import { PackageMarketplacePluginCard } from "../PackageMarketplacePluginCard";
const languageRefresh = vi.hoisted(() => ({
  reload: vi.fn().mockResolvedValue(undefined),
  sync: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/shared/i18n/model/availableLanguages", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/shared/i18n/model/availableLanguages")
  >()),
  reloadPluginLanguageResources: languageRefresh.reload,
}));
vi.mock("@/shared/store/user", () => ({
  useUser: (
    select: (state: { syncActiveLanguage: () => Promise<void> }) => unknown,
  ) => select({ syncActiveLanguage: languageRefresh.sync }),
}));
vi.mock("@/shared/config/panel-build", () => ({
  PANEL_BUILD: { version: "1.4.0" },
}));

vi.mock("../../sdk/registry", () => ({
  getBundledFrontendPlugin: vi.fn(),
  notifyPluginsChanged: vi.fn(),
}));
vi.mock("../../native/nativePlugins", () => ({
  nativePluginsApi: { catalog: vi.fn(), install: vi.fn(), upgrade: vi.fn() },
}));
vi.mock("../../native/refreshNativePluginAccess", () => ({
  refreshNativePluginAccess: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../api/pluginsApi", () => ({
  pluginsApi: { list: vi.fn(), install: vi.fn(), installFromCatalog: vi.fn() },
}));
const manifest: FunctionalPluginManifest = {
  schemaVersion: 1,
  id: "example.notifications",
  version: "0.2.0",
  runtime: "native",
  type: "integration",
  name: "Notification Center",
  description: "Webhook messages",
  compatibility: { pluginApiVersion: 1, minimumPanelVersion: "0.0.0" },
  translations: {
    namespace: "plugin.example.notifications",
    defaultLanguage: "en",
    languages: ["en"],
  },
  database: { schema: "plugin_notifications", migrations: [] },
  permissions: [],
};
const plugin: NativeMarketplacePlugin = {
  id: manifest.id,
  name: manifest.name!,
  description: manifest.description,
  runtime: "native",
  type: "integration",
  compatibility: manifest.compatibility,
  repositoryUrl: "https://github.com/Tyravex/tyravex-plugins",
  path: "integrations/notifications",
  languages: ["en"],
  publishedVersion: "0.2.0",
  compiledVersion: "0.2.0",
};
const host = (
  installed: NativePluginInventoryEntry["installed"] = null,
): NativePluginInventoryEntry => ({ manifest, source: "BUNDLED", installed });
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuthStore.setState({
    user: {
      id: 1,
      permissions: ["plugin:read", "plugin:manage"],
    } as SessionUser,
    sessionVersion: 1,
  });
  vi.mocked(getBundledFrontendPlugin).mockReturnValue({
    manifest,
    translations: {},
    Preview: () => <p>Plugin preview content</p>,
  });
  vi.mocked(nativePluginsApi.catalog).mockResolvedValue([host()]);
  vi.mocked(nativePluginsApi.install).mockResolvedValue({});
  vi.mocked(pluginsApi.list).mockResolvedValue([]);
  languageRefresh.reload.mockResolvedValue(undefined);
  languageRefresh.sync.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  client.clear();
  useAuthStore.setState({ user: null });
});
async function show(
  value = plugin,
  verified = true,
  copies = 1,
  packagePlugin?: MarketplacePlugin,
) {
  const instance = createInstance();
  await instance.init({
    lng: "en",
    fallbackLng: "en",
    resources: {
      en: {
        translation: {
          common: { confirm: "Confirm", close: "Close" },
          adminPlugins: {
            uninstall: { confirmLabel: "Enter ID" },
            types: { INTEGRATION: "Integration" },
          },
        },
      },
    },
  });
  registerPluginManagementResources(instance);
  render(
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          {packagePlugin ? (
            <PackageMarketplacePluginCard plugin={packagePlugin} official />
          ) : (
            Array.from({ length: copies }, (_, index) => (
              <NativeMarketplacePluginCard
                key={index}
                plugin={value}
                publicationVerified={verified}
              />
            ))
          )}
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
it("installs a bundled plugin after one explicit button confirmation without typing an identifier", async () => {
  await show();
  fireEvent.click(await screen.findByRole("button", { name: "Install" }));
  expect(nativePluginsApi.install).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Install" }),
  );
  await waitFor(() =>
    expect(nativePluginsApi.install).toHaveBeenCalledWith(plugin.id, plugin.id),
  );
  expect(
    screen.queryByText(
      "The native plugin must be included in this panel build.",
    ),
  ).toBeNull();
});
it("keeps plugin-owned preview without installing anything", async () => {
  await show();
  fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
  expect(await screen.findByText("Plugin preview content")).toBeTruthy();
  expect(nativePluginsApi.install).not.toHaveBeenCalled();
});
it("does not allow installation for a frontend/backend version mismatch", async () => {
  vi.mocked(nativePluginsApi.catalog).mockResolvedValue([
    { ...host(), manifest: { ...manifest, version: "0.1.0" } },
  ]);
  await show();
  expect(await screen.findByText("Not in this build")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
});
it("honors a backend compatibility rejection even when the frontend accepts the manifest", async () => {
  vi.mocked(nativePluginsApi.catalog).mockResolvedValue([
    {
      ...host(),
      compatibilityStatus: { compatible: false, code: "PANEL_TOO_OLD" },
    },
  ]);
  await show();
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("Incompatible"),
  );
  expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
});
const languagePackage: MarketplacePlugin = {
  id: "example.language.german",
  name: "German Language",
  description: "German translations",
  type: "language",
  version: "1.2.0",
  downloadUrl:
    "https://github.com/Tyravex/tyravex-plugins/releases/download/1.2.0/german.zip",
  sha256: "a".repeat(64),
};
it("installs an official language package directly from the catalog without a ZIP upload", async () => {
  await show(plugin, true, 1, languagePackage);
  fireEvent.click(await screen.findByRole("button", { name: "Install" }));
  expect(
    screen
      .getByRole("article", { name: "German Language" })
      .querySelector("footer"),
  ).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Download package" })).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(pluginsApi.install).not.toHaveBeenCalled();
  expect(pluginsApi.installFromCatalog).not.toHaveBeenCalled();
  vi.mocked(pluginsApi.list).mockResolvedValue([
    {
      id: languagePackage.id,
      type: "LANGUAGE",
      version: languagePackage.version,
      status: "INSTALLED",
      sourceRepository: null,
      installedAt: "2026-01-01",
      updatedAt: "2026-01-01",
    },
  ]);
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Install" }),
  );
  await waitFor(() =>
    expect(pluginsApi.installFromCatalog).toHaveBeenCalledWith(
      languagePackage.id,
      { version: languagePackage.version, sha256: languagePackage.sha256 },
    ),
  );
  expect(
    await screen.findByRole("link", { name: "Plugin management" }),
  ).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Installed");
  await waitFor(() => expect(languageRefresh.reload).toHaveBeenCalledOnce());
  expect(languageRefresh.sync).toHaveBeenCalledOnce();
});
it("shows a package update and routes installed plugins to their existing update flow", async () => {
  vi.mocked(pluginsApi.list).mockResolvedValue([
    {
      id: languagePackage.id,
      type: "LANGUAGE",
      version: "1.1.0",
      status: "INSTALLED",
      sourceRepository: null,
      installedAt: "2026-01-01",
      updatedAt: "2026-01-01",
    },
  ]);
  await show(plugin, true, 1, languagePackage);
  expect(
    await screen.findByRole("link", { name: "Review update" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Install from file" }),
  ).toBeNull();
});
it("distinguishes unavailable publication from an unpublished local plugin", async () => {
  await show({ ...plugin, publishedVersion: null }, false);
  await screen.findByRole("button", { name: "Install" });
  fireEvent.click(screen.getByText("Technical details"));
  expect(screen.getByText(/Could not verify publication/)).toBeTruthy();
  expect(screen.queryByText(/Not listed in the repository/)).toBeNull();
});
it("shares a single inventory request across all cards and never claims installation when it fails", async () => {
  vi.mocked(nativePluginsApi.catalog).mockRejectedValue(new Error("Offline"));
  await show(plugin, true, 2);
  await waitFor(() =>
    expect(
      screen.getAllByText(/Could not verify the installed plugins/),
    ).toHaveLength(2),
  );
  expect(nativePluginsApi.catalog).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole("status").map((item) => item.textContent)).toEqual(
    ["Verification failed", "Verification failed"],
  );
  expect(screen.queryByText("Checking availability")).toBeNull();
  expect(
    screen.getAllByRole("button", { name: "Retry verification" }),
  ).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
});

it("explains concrete manifest requirements without repeating the compatibility label", async () => {
  await show();
  expect(
    await screen.findByText("Compatible with this panel version"),
  ).toBeTruthy();
  fireEvent.focus(screen.getByRole("button", { name: "Plugin compatibility" }));
  const tip = screen.getByRole("tooltip");
  expect(tip.textContent).toContain("Your panel version: 1.4.0");
  expect(tip.textContent).toContain("No minimum release specified");
  expect(tip.textContent).toContain("Required plugin API: 1");
  expect(tip.textContent).toContain(
    "Package contents are validated separately",
  );
  expect(tip.textContent).not.toContain("Compatible with this panel.");
});

it("shows undeclared requirements instead of inventing compatibility", async () => {
  // Simulate an older repository entry without bypassing the catalog DTO type.
  const undeclaredManifest = {
    ...manifest,
    compatibility: undefined,
  } as unknown as FunctionalPluginManifest;
  vi.mocked(nativePluginsApi.catalog).mockResolvedValue([
    { ...host(), manifest: undeclaredManifest },
  ]);
  vi.mocked(getBundledFrontendPlugin).mockReturnValue({
    manifest: undeclaredManifest,
    translations: {},
  } as never);
  await show({ ...plugin, compatibility: undefined });
  expect(await screen.findByText("Compatibility not declared")).toBeTruthy();
  fireEvent.focus(screen.getByRole("button", { name: "Plugin compatibility" }));
  expect(screen.getByRole("tooltip").textContent).toContain(
    "Minimum panel version: Not declared",
  );
});
it("shows installed versions and removes install actions for read-only administrators", async () => {
  useAuthStore.setState({
    user: { id: 1, permissions: ["plugin:read"] } as SessionUser,
  });
  vi.mocked(nativePluginsApi.catalog).mockResolvedValue([
    host({ version: "0.1.0", status: "INSTALLED" }),
  ]);
  await show();
  expect(await screen.findByText("Update available")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Apply compiled update" }),
  ).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "Plugin management" })
      .getAttribute("href"),
  ).toContain(encodeURIComponent(plugin.id));
  expect(
    within(screen.getByRole("article")).getByText(/Installed version: 0.1.0/),
  ).toBeTruthy();
});
it("does not reuse the previous administrator's inventory after an account switch", async () => {
  let resolve!: (entries: NativePluginInventoryEntry[]) => void;
  vi.mocked(nativePluginsApi.catalog)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValue([]);
  await show();
  await waitFor(() =>
    expect(nativePluginsApi.catalog).toHaveBeenCalledTimes(1),
  );
  act(() =>
    useAuthStore.setState({
      user: {
        id: 2,
        permissions: ["plugin:read", "plugin:manage"],
      } as SessionUser,
      sessionVersion: 2,
    }),
  );
  await act(async () => {
    resolve([host()]);
  });
  expect(await screen.findByText("Not in this build")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
});
