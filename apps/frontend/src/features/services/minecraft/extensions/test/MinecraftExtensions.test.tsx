// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type {
  MinecraftExtensionManagerView,
  ServicePermission,
} from "@shared/types";
import { ServiceAccessContext } from "../../../access/ServiceAccessContext";
import { MinecraftExtensions } from "../MinecraftExtensions";
import { minecraftProfile } from "../../../workspace/profiles/minecraft/minecraft.profile";

const mock = vi.hoisted(() => ({
  view: vi.fn(),
  search: vi.fn(),
  versions: vi.fn(),
  prepare: vi.fn(),
  manage: vi.fn(),
  apply: vi.fn(),
  user: 7,
  session: 1,
}));
vi.mock("../api/minecraftExtensionsApi", () => ({
  minecraftExtensionsApi: () => mock,
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: mock.user }, sessionVersion: mock.session }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));

let client: QueryClient;
let permissions: ServicePermission[];
const snapshot = (
  changes: Partial<MinecraftExtensionManagerView> = {},
): MinecraftExtensionManagerView => ({
  revision: "a".repeat(64),
  installed: [],
  history: [],
  localFiles: [],
  detectedEngine: "fabric",
  detection: "DETECTED",
  engine: "fabric",
  configuredEngine: "fabric",
  gameVersion: "1.21.1",
  canManage: true,
  managementReady: true,
  compatible: true,
  running: false,
  ...changes,
});
function View() {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ServiceAccessContext.Provider
          value={{
            id: "s",
            name: "Minecraft",
            access: { serviceId: "s", ownerId: 7, isOwner: false, permissions },
          }}
        >
          <MinecraftExtensions id="s" serviceName="Minecraft" />
        </ServiceAccessContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mock.user = 7;
  mock.session = 1;
  permissions = [
    "service:view",
    "service:minecraft:extensions:view",
    "service:minecraft:extensions",
  ];
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  mock.view.mockResolvedValue(snapshot());
  mock.search.mockResolvedValue({
    hits: [
      {
        projectId: "p",
        title: "Example project",
        description: "Project help",
        kind: "mod",
      },
    ],
    total: 1,
    offset: 0,
    limit: 20,
  });
  mock.versions.mockResolvedValue([
    {
      id: "stable",
      name: "Stable 1",
      version: "1",
      channel: "release",
      publishedAt: "2026-12-01T10:00:00Z",
    },
    {
      id: "beta",
      name: "Beta 2",
      version: "2",
      channel: "beta",
      publishedAt: "2026-12-02T10:00:00Z",
    },
  ]);
  mock.prepare.mockResolvedValue({
    id: "plan",
    action: "INSTALL",
    engine: "fabric",
    gameVersion: "1.21.1",
    files: [],
    remove: [],
    bytes: 0,
    backupRequired: true,
    expiresAt: new Date(Date.now() + 600000).toISOString(),
  });
});
afterEach(() => {
  cleanup();
  client.clear();
});

describe("Engine-specific Minecraft extension manager", () => {
  it.each(["vanilla", "custom", undefined])(
    "hides extension navigation for %s",
    (engine) => {
      expect(minecraftProfile(engine).sections).not.toContain(
        "minecraft-extensions",
      );
      expect(minecraftProfile(engine).sections).not.toContain(
        "minecraft-modpacks",
      );
    },
  );
  it.each(["paper", "spigot", "purpur"])(
    "offers plugins without modpacks on %s",
    (engine) => {
      expect(minecraftProfile(engine).sections).toContain(
        "minecraft-extensions",
      );
      expect(minecraftProfile(engine).sections).not.toContain(
        "minecraft-modpacks",
      );
    },
  );
  it.each(["fabric", "forge", "neoforge"])(
    "offers mods and modpacks on %s",
    (engine) => {
      expect(minecraftProfile(engine).sections).toContain(
        "minecraft-extensions",
      );
      expect(minecraftProfile(engine).sections).toContain("minecraft-modpacks");
    },
  );
  it("does not fetch data for a basic viewer or reuse it after permission revocation", async () => {
    permissions = ["service:view"];
    const mounted = render(<View />);
    expect(mock.view).not.toHaveBeenCalled();
    expect(screen.getByText("services.access.denied.title")).toBeTruthy();
    permissions = ["service:view", "service:minecraft:extensions:view"];
    mounted.rerender(<View />);
    await screen.findByText("Example project");
    permissions = ["service:view"];
    mounted.rerender(<View />);
    expect(screen.queryByText("Example project")).toBeNull();
  });
  it("requires updated helper metadata before requesting a catalog", async () => {
    mock.view.mockResolvedValue(snapshot({ managementReady: false }));
    render(<View />);
    await screen.findByText("services.minecraftExtensions.agentUpdate");
    expect(mock.search).not.toHaveBeenCalled();
  });
  it("chooses an explicit compatible version and prepares a plan without applying it", async () => {
    render(<View />);
    await screen.findByText("Example project");
    expect(mock.search).toHaveBeenCalledWith(
      { q: "", kind: "mod", offset: 0, sort: "relevance" },
      expect.any(AbortSignal),
    );
    fireEvent.click(
      screen.getByText("services.minecraftExtensions.chooseVersion"),
    );
    await screen.findByText("Beta 2");
    fireEvent.click(screen.getByRole("radio", { name: /Beta 2/ }));
    fireEvent.click(screen.getByText("services.minecraftExtensions.prepare"));
    await waitFor(() => expect(mock.prepare).toHaveBeenCalledWith("p", "beta"));
    expect(mock.apply).not.toHaveBeenCalled();
    await screen.findByText("services.minecraftExtensions.backupBefore");
  });
  it("shows manual JARs and disables all mutations for read-only access", async () => {
    permissions = ["service:view", "service:minecraft:extensions:view"];
    mock.view.mockResolvedValue(
      snapshot({
        localFiles: [
          {
            path: "mods/manual.jar",
            filename: "manual.jar",
            kind: "mod",
            size: 12,
            managed: false,
            enabled: true,
          },
        ],
      }),
    );
    render(<View />);
    await screen.findByText("Example project");
    fireEvent.click(
      screen.getByText("services.minecraftExtensions.tabs.installed"),
    );
    await screen.findByText("manual.jar");
    expect(
      (
        screen.getByText(
          "services.minecraftExtensions.actions.DISABLE",
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByText(
          "services.minecraftExtensions.actions.REMOVE",
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mock.manage).not.toHaveBeenCalled();
  });
  it("plans a manual toggle and keeps it separate from dispatch", async () => {
    mock.view.mockResolvedValue(
      snapshot({
        localFiles: [
          {
            path: "mods/manual.jar",
            filename: "manual.jar",
            kind: "mod",
            size: 12,
            managed: false,
            enabled: true,
          },
        ],
      }),
    );
    mock.manage.mockResolvedValue({
      id: "toggle",
      action: "DISABLE",
      target: "mods/manual.jar",
      engine: "fabric",
      gameVersion: "1.21.1",
      files: [],
      remove: [],
      bytes: 0,
      backupRequired: true,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    });
    mock.apply.mockResolvedValue({});
    render(<View />);
    await screen.findByText("Example project");
    fireEvent.click(
      screen.getByText("services.minecraftExtensions.tabs.installed"),
    );
    fireEvent.click(
      await screen.findByText("services.minecraftExtensions.actions.DISABLE"),
    );
    await waitFor(() =>
      expect(mock.manage).toHaveBeenCalledWith("DISABLE", "mods/manual.jar"),
    );
    expect(mock.apply).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByText("services.minecraftExtensions.install"),
    );
    await waitFor(() =>
      expect(mock.apply).toHaveBeenCalledWith("toggle", "Minecraft"),
    );
  });
});
