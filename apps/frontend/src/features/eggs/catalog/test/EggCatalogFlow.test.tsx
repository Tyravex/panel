// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { EggRepositoryCatalog } from "../../components/EggRepositoryCatalog";
import { eggsApi } from "../../api/eggsApi";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const auth = vi.hoisted(() => ({ permissions: ["egg:import"] }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (
    selector: (state: {
      user: { id?: number; permissions: string[] };
    }) => unknown,
  ) => selector({ user: { permissions: auth.permissions } }),
}));
vi.mock("../../api/eggsApi", () => ({
  eggsApi: {
    preview: vi.fn(),
    sync: vi.fn(),
    repositoryEggs: vi.fn(),
    approve: vi.fn(),
    enable: vi.fn(),
  },
}));
const rows = [
  {
    key: "tyravex.discord.nodejs",
    path: "node.json",
    version: "1.1.0",
    state: "NEW",
    manifest: { name: "Discord Node", description: "Discord runtime" },
  },
  {
    key: "tyravex.minecraft.java.vanilla",
    name: "Minecraft Vanilla",
    path: "eggs-v2/games/minecraft/egg.json",
    version: "1.0.0",
    state: "UNSUPPORTED",
    manifest: null,
  },
];
describe("Egg catalog workflow", () => {
  beforeEach(() => {
    auth.permissions = ["egg:import"];
    vi.resetAllMocks();
    vi.mocked(eggsApi.preview).mockResolvedValue({
      repositoryId: "repo",
      digest: "reviewed",
      commit: null,
      entries: rows,
    } as unknown as Awaited<ReturnType<typeof eggsApi.preview>>);
    vi.mocked(eggsApi.repositoryEggs).mockResolvedValue([]);
    vi.mocked(eggsApi.sync).mockResolvedValue({ imported: 1, skipped: 0 });
  });
  afterEach(cleanup);
  const mount = (props = {}) =>
    render(
      <MemoryRouter>
        <EggRepositoryCatalog repositoryId="repo" enabled {...props} />
      </MemoryRouter>,
    );
  it("explains the required panel upgrade and never offers a blocked import", async () => {
    vi.mocked(eggsApi.preview).mockResolvedValue({
      repositoryId: "repo",
      digest: "reviewed",
      commit: null,
      entries: [
        {
          ...rows[0],
          minPanelVersion: "1.0.0-rc.15",
          panelCompatibility: "UPDATE_REQUIRED",
          state: "UNSUPPORTED",
          error: "EGG_PANEL_VERSION_REQUIRED",
        },
      ],
    } as unknown as Awaited<ReturnType<typeof eggsApi.preview>>);
    mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("eggs.marketplace.minimumPanelVersion");
    expect(
      screen.getByText("eggs.marketplace.panelUpdateRequired"),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "eggs.catalogFlow.add" }),
    ).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(eggsApi.sync).not.toHaveBeenCalled();
  });
  it("allows one-click import and links the next approval step", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Discord Node");
    vi.mocked(eggsApi.repositoryEggs).mockResolvedValue([
      {
        id: "imported",
        key: "tyravex.discord.nodejs",
        name: "Discord Node",
        version: "1.1.0",
        approvalStatus: "PENDING",
        isEnabled: false,
        _count: { services: 0 },
      },
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "eggs.catalogFlow.add" }),
    );
    await waitFor(() =>
      expect(eggsApi.sync).toHaveBeenCalledWith(
        "repo",
        ["node.json"],
        "reviewed",
        false,
      ),
    );
    expect(
      (
        await screen.findByRole("link", { name: /eggs.catalogFlow.activate/ })
      ).getAttribute("href"),
    ).toBe("/admin/eggs/imported");
  });
  it("shows Minecraft as unsupported and never offers an import action for it", async () => {
    mount({ eggKey: "tyravex.minecraft.java.vanilla" });
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Minecraft Vanilla");
    expect(screen.getByText("eggs.catalogFlow.unsupported")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "eggs.catalogFlow.importUpdate" }),
    ).toBeNull();
    expect(screen.queryByText("Discord Node")).toBeNull();
  });
  it("filters unrelated Eggs from a version update", async () => {
    mount({ eggKey: "tyravex.discord.nodejs", currentVersion: "1.0.0" });
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Discord Node");
    expect(screen.getByText("1.0.0 → v1.1.0")).toBeTruthy();
    expect(screen.queryByText("Minecraft Vanilla")).toBeNull();
  });
  it("keeps an added marker after reopening the catalog and offers details instead of importing again", async () => {
    vi.mocked(eggsApi.repositoryEggs).mockResolvedValue([
      {
        id: "existing",
        key: rows[0].key,
        name: "Discord",
        version: "1.1.0",
        approvalStatus: "APPROVED",
        isEnabled: true,
        _count: { services: 2 },
      },
    ]);
    let view = mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("eggs.marketplace.added");
    expect(
      screen.queryByRole("button", { name: "eggs.catalogFlow.add" }),
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: "eggs.details" }).getAttribute("href"),
    ).toBe("/admin/eggs/existing");
    view.unmount();
    view = mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("eggs.marketplace.added");
    expect(eggsApi.sync).not.toHaveBeenCalled();
    view.unmount();
  });
  it("filters added and missing definitions independently", async () => {
    vi.mocked(eggsApi.repositoryEggs).mockResolvedValue([
      {
        id: "existing",
        key: rows[0].key,
        name: "Discord",
        version: "1.1.0",
        approvalStatus: "PENDING",
        isEnabled: false,
        _count: { services: 0 },
      },
    ]);
    mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Discord Node");
    fireEvent.change(
      screen.getByRole("combobox", { name: "eggs.marketplace.filter" }),
      { target: { value: "added" } },
    );
    expect(screen.queryByText("Minecraft Vanilla")).toBeNull();
    expect(screen.getByText("Discord Node")).toBeTruthy();
    fireEvent.change(
      screen.getByRole("combobox", { name: "eggs.marketplace.filter" }),
      { target: { value: "notAdded" } },
    );
    expect(screen.queryByText("Discord Node")).toBeNull();
    expect(screen.getByText("Minecraft Vanilla")).toBeTruthy();
  });
  it("only offers add-and-publish with all administrative permissions", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Discord Node");
    expect(
      screen.queryByRole("button", { name: "eggs.marketplace.addAndPublish" }),
    ).toBeNull();
  });
  it("defaults to enabling new imports for administrators without an approval call", async () => {
    auth.permissions = ["egg:import", "egg:manage"];
    mount();
    fireEvent.click(screen.getByRole("button", { name: "eggs.loadCatalog" }));
    await screen.findByText("Discord Node");
    expect(
      (
        screen.getByRole("checkbox", {
          name: "eggs.enableOnImport",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "eggs.catalogFlow.add" }),
    );
    await waitFor(() =>
      expect(eggsApi.sync).toHaveBeenCalledWith(
        "repo",
        ["node.json"],
        "reviewed",
        true,
      ),
    );
  });
});
