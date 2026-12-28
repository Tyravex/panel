// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ArtworkLibrary, ArtworkChoice } from "@shared/types";
import type { User } from "@/entities/User";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import { ArtworkLibraryScreen } from "../ArtworkLibraryScreen";
import { ArtworkChoiceEditor } from "../../editor/ArtworkChoiceEditor";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/api/client", () => ({
  api: {
    defaults: { baseURL: "http://localhost:3000" },
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({
    markSaved: vi.fn(),
    requestAction: (work: () => void) => work(),
  }),
}));
const base: ArtworkChoice = {
  id: "custom",
  name: "Own variant",
  targetKind: "EGG",
  targetKey: '["repo","minecraft"]',
  bannerAssetId: null,
  iconAssetId: "icon",
  isEnabled: true,
  isDefault: true,
  sortOrder: 0,
  version: 4,
};
const library: ArtworkLibrary = {
  assets: [
    { id: "banner", name: "Banner", width: 1600, height: 400 },
    { id: "icon", name: "Icon", width: 256, height: 256 },
    { id: "unused", name: "Unused", width: 1024, height: 256 },
  ],
  choices: [
    base,
    {
      ...base,
      id: "source",
      name: "Repository variant",
      targetKind: "EGG_SOURCE",
      targetKey: '["repo","minecraft","1.0.0"]',
      bannerAssetId: "banner",
      iconAssetId: null,
    },
  ],
  categories: [{ id: "category", name: "Games", key: "server" }],
  eggs: [
    {
      id: "egg",
      key: "minecraft",
      name: "Minecraft",
      version: "1.0.0",
      repositoryId: "repo",
      categoryKey: "server",
      profiles: [],
    },
  ],
  services: [],
};
const clients: QueryClient[] = [];
function wrap(node: React.ReactNode, entry = "/admin/artwork") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.get).mockResolvedValue({ data: library });
  vi.mocked(api.patch).mockResolvedValue({ data: {} });
  useAuthStore.setState({
    user: { id: 7, permissions: ["settings:read", "settings:manage"] } as User,
  });
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  useAuthStore.setState({ user: null });
});
it("includes repository defaults in assignments and previews source cards without writes", async () => {
  wrap(<ArtworkLibraryScreen />);
  await screen.findByText("Own variant");
  expect(screen.getByText("Repository variant")).toBeTruthy();
  expect(
    screen.getByText("appearance.artworkUi.repositoryDefault"),
  ).toBeTruthy();
  fireEvent.change(
    screen.getByRole("combobox", { name: "appearance.target" }),
    {
      target: { value: "EGG" },
    },
  );
  expect(screen.getByText("Repository variant")).toBeTruthy();
  expect(screen.getByText("Own variant")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("link", {
      name: "appearance.artworkUi.tabs.repositories",
    }),
  );
  await screen.findByText("Repository variant");
  expect(screen.queryByText("Own variant")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "appearance.artworkUi.openPreview" }),
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "appearance.artworkUi.mobile" }),
  );
  expect(
    screen
      .getByRole("button", { name: "appearance.artworkUi.mobile" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(api.post).not.toHaveBeenCalled();
  expect(api.patch).not.toHaveBeenCalled();
});
it("shows where images are used and prevents deleting referenced files in the library", async () => {
  wrap(<ArtworkLibraryScreen />, "/admin/artwork?tab=library");
  const heading = await screen.findByRole("heading", { name: "Banner" });
  const article = heading.closest("article")!;
  expect(
    (
      within(article).getByRole("button", {
        name: "appearance.artworkUi.remove",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(
    within(article).getByText("appearance.artworkUi.whereUsed"),
  ).toBeTruthy();
  expect(api.delete).not.toHaveBeenCalled();
});
it("selects an image visually and saves an existing assignment with its revision", async () => {
  const saved = vi.fn();
  wrap(
    <ArtworkChoiceEditor
      library={library}
      choice={base}
      canEdit
      onSaved={saved}
      onCancel={vi.fn()}
    />,
  );
  fireEvent.click(
    screen.getAllByRole("button", {
      name: "appearance.artworkUi.chooseImage",
    })[0],
  );
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: /Banner/ }));
  fireEvent.click(screen.getByRole("button", { name: "appearance.save" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith(
      "/admin/artwork/choices/custom",
      expect.objectContaining({
        bannerAssetId: "banner",
        iconAssetId: "icon",
        version: 4,
        referenceId: "egg",
      }),
    ),
  );
  await waitFor(() => expect(saved).toHaveBeenCalled());
});
it("does not offer mutation actions to a read-only administrator", async () => {
  useAuthStore.setState({
    user: { id: 7, permissions: ["settings:read"] } as User,
  });
  wrap(<ArtworkLibraryScreen />);
  await screen.findByText("Own variant");
  expect(
    screen.queryByRole("link", { name: "appearance.addChoice" }),
  ).toBeNull();
  expect(screen.queryByRole("link", { name: "common.edit" })).toBeNull();
  expect(
    screen.getAllByRole("button", { name: "appearance.artworkUi.openPreview" }),
  ).toHaveLength(2);
});

const missingArtwork: ArtworkLibrary = {
  ...library,
  choices: [],
  eggs: library.eggs.map((egg) => ({
    ...egg,
    artwork: {
      targetKeys: ['["repo","minecraft","1.0.0"]'],
      canImport: true,
    },
  })),
};
it("confirms removal of downloaded assignments before deleting and refreshing", async () => {
  vi.mocked(api.delete).mockImplementation(async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { ...library, choices: [base] },
    });
    return { data: { removed: true } };
  });
  wrap(<ArtworkLibraryScreen />, "/admin/artwork?tab=repositories");
  fireEvent.click(
    await screen.findByRole("button", {
      name: "appearance.artworkUi.removeAssignment",
    }),
  );
  expect(api.delete).not.toHaveBeenCalled();
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "appearance.artworkUi.remove",
    }),
  );
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith("/admin/artwork/choices/source"),
  );
  await waitFor(() =>
    expect(screen.queryByText("Repository variant")).toBeNull(),
  );
});
it("downloads missing repository artwork and refreshes assignments", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: missingArtwork });
  vi.mocked(api.post).mockImplementation(async () => {
    vi.mocked(api.get).mockResolvedValue({ data: library });
    return { data: { imported: 1 } };
  });
  wrap(<ArtworkLibraryScreen />, "/admin/artwork?tab=repositories");
  fireEvent.click(
    await screen.findByRole("button", {
      name: "appearance.artworkUi.download",
    }),
  );
  await screen.findByText("Repository variant");
  expect(api.post).toHaveBeenCalledWith("/admin/eggs/egg/artwork");
  expect(
    screen.queryByRole("button", { name: "appearance.artworkUi.download" }),
  ).toBeNull();
});
it("preserves the download action after an import failure", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: missingArtwork });
  vi.mocked(api.post).mockRejectedValue(new Error("Network failure"));
  wrap(<ArtworkLibraryScreen />, "/admin/artwork?tab=repositories");
  fireEvent.click(
    await screen.findByRole("button", {
      name: "appearance.artworkUi.download",
    }),
  );
  await screen.findByRole("alert");
  expect(
    screen
      .getByRole("button", { name: "appearance.artworkUi.download" })
      .hasAttribute("disabled"),
  ).toBe(false);
});
it("shows missing artwork without allowing a read-only administrator to import it", async () => {
  useAuthStore.setState({
    user: { id: 7, permissions: ["settings:read"] } as User,
  });
  vi.mocked(api.get).mockResolvedValue({ data: missingArtwork });
  wrap(<ArtworkLibraryScreen />, "/admin/artwork?tab=repositories");
  await screen.findByText("Minecraft");
  expect(
    screen.queryByRole("button", { name: "appearance.artworkUi.download" }),
  ).toBeNull();
  expect(api.post).not.toHaveBeenCalled();
});
