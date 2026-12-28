// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  DEFAULT_PANEL_BRANDING,
  createDefaultPanelFooterLinks,
} from "@shared/types";
import { BrandingSettingsCard } from "../BrandingSettingsCard";
import { BrandingProvider } from "@/app/providers/BrandingProvider";
import { Footer } from "@/widgets/footer";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  upload: vi.fn(),
  save: vi.fn(),
  history: vi.fn(),
  storage: vi.fn(),
  restore: vi.fn(),
  cleanupStorage: vi.fn(),
  canManage: true,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: Object.assign(
    (selector: (state: unknown) => unknown) =>
      selector({
        sessionVersion: 0,
        user: {
          id: 7,
          permissions: mocks.canManage
            ? ["settings:read", "settings:manage"]
            : ["settings:read"],
        },
      }),
    {
      getState: () => ({
        sessionVersion: 0,
        user: {
          id: 7,
          permissions: mocks.canManage
            ? ["settings:read", "settings:manage"]
            : ["settings:read"],
        },
      }),
    },
  ),
}));
vi.mock("../../api/brandingSettings.api", () => ({
  brandingSettingsApi: {
    get: mocks.get,
    upload: mocks.upload,
    save: mocks.save,
    history: mocks.history,
    storage: mocks.storage,
    restore: mocks.restore,
    cleanup: mocks.cleanupStorage,
  },
}));
vi.mock("@/shared/branding/branding.api", () => ({
  getPublicBranding: () => Promise.resolve(DEFAULT_PANEL_BRANDING),
  brandingAssetUrl: (url: string | null, size?: number) =>
    url ? `${url}${size ? `?size=${size}` : ""}` : null,
}));

function mount(onDirtyChange = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <BrandingProvider>
            <BrandingSettingsCard onDirtyChange={onDirtyChange} />
            <Footer />
          </BrandingProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
    client,
  };
}

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.canManage = true;
  mocks.get.mockResolvedValue(DEFAULT_PANEL_BRANDING);
  mocks.history.mockResolvedValue({
    items: [
      {
        id: "history-1",
        createdAt: "2026-12-18T10:00:00.000Z",
        actorId: 7,
        reason: "UPDATE",
        restoredFromId: null,
        isCurrent: false,
        branding: { ...DEFAULT_PANEL_BRANDING, panelName: "Earlier branding" },
      },
    ],
    nextCursor: null,
    currentUpdatedAt: null,
  });
  mocks.storage.mockResolvedValue({
    quotaBytes: 104857600,
    usedBytes: 2097152,
    assetCount: 2,
    referencedBytes: 1048576,
    referencedCount: 1,
    reclaimableBytes: 1048576,
    reclaimableCount: 1,
    gracePeriodHours: 24,
  });
  mocks.cleanupStorage.mockResolvedValue({
    deletedCount: 1,
    deletedBytes: 1048576,
  });
  mocks.restore.mockResolvedValue({
    ...DEFAULT_PANEL_BRANDING,
    panelName: "Earlier branding",
    updatedAt: "2026-12-18T11:00:00.000Z",
  });
  mocks.upload.mockResolvedValue("a".repeat(64));
  mocks.save.mockImplementation(async (value) => ({
    ...DEFAULT_PANEL_BRANDING,
    ...value,
    showPoweredBy: value.panelName !== "Tyravex",
    iconUrl: value.iconHash ? `/branding/assets/icon/${value.iconHash}` : null,
  }));
  URL.createObjectURL = vi.fn().mockReturnValue("blob:branding-preview");
  URL.revokeObjectURL = vi.fn();
});

describe("Panel branding settings", () => {
  it("keeps the identity preview and summary synchronized with a local draft before any persistence", async () => {
    const dirty = vi.fn();
    mount(dirty);
    const name = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(name.disabled).toBe(false));
    const summary = screen
      .getByRole("heading", {
        name: "adminSettings.personalization.editor.summary",
      })
      .closest("section")!;
    const preview = screen.getByRole("region", {
      name: "adminSettings.branding.preview",
    });
    fireEvent.change(name, { target: { value: "Nebula Hosting" } });
    fireEvent.change(
      screen.getByLabelText("adminSettings.branding.shortName"),
      { target: { value: "Nebula" } },
    );
    expect(within(summary).getByText("Nebula Hosting")).toBeTruthy();
    expect(within(summary).getByText("Nebula")).toBeTruthy();
    expect(within(preview).getByText("Nebula")).toBeTruthy();
    expect(
      within(summary).getByText("adminSettings.workspace.unsaved"),
    ).toBeTruthy();
    expect(dirty).toHaveBeenLastCalledWith(true);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(document.title).toBe("Tyravex");
  });
  it("restores the complete defaults only into a draft without uploading, saving or losing the saved baseline", async () => {
    mocks.get.mockResolvedValue({
      ...DEFAULT_PANEL_BRANDING,
      panelName: "Custom",
      shortName: "CP",
      logoHash: "b".repeat(64),
      iconHash: "c".repeat(64),
      logoUrl: "/custom-logo.png",
      iconUrl: "/custom-icon.png",
      loginBackgroundHash: "d".repeat(64),
      loginBackgroundUrl: "/custom-background.png",
      loginBackgroundDim: 25,
      footerLinks: [{ kind: "help", url: "https://example.invalid/help" }],
    });
    const dirty = vi.fn();
    mount(dirty);
    const name = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(name.disabled).toBe(false));
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.personalization.editor.useDefaults",
      }),
    );
    expect(name.value).toBe("Tyravex");
    expect(
      (
        screen.getByLabelText(
          "adminSettings.branding.shortName",
        ) as HTMLInputElement
      ).value,
    ).toBe("Tyravex");
    expect(
      (screen.getByLabelText("adminSettings.branding.dim") as HTMLInputElement)
        .value,
    ).toBe("65");
    for (const link of createDefaultPanelFooterLinks())
      expect(
        (
          screen.getByLabelText(
            `adminSettings.branding.footerLabels.${link.kind}`,
          ) as HTMLInputElement
        ).value,
      ).toBe(link.url);
    const summary = screen
      .getByRole("heading", {
        name: "adminSettings.personalization.editor.summary",
      })
      .closest("section")!;
    expect(
      within(summary).getAllByText(
        "adminSettings.personalization.editor.default",
      ),
    ).toHaveLength(3);
    expect(
      screen.queryByAltText("adminSettings.branding.logoPreview"),
    ).toBeNull();
    expect(
      screen.queryByAltText("adminSettings.branding.iconPreview"),
    ).toBeNull();
    expect(dirty).toHaveBeenLastCalledWith(true);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "adminSettings.branding.discard" }),
    );
    expect(name.value).toBe("Custom");
    expect(
      (
        screen.getByLabelText(
          "adminSettings.branding.shortName",
        ) as HTMLInputElement
      ).value,
    ).toBe("CP");
    expect(
      (screen.getByLabelText("adminSettings.branding.dim") as HTMLInputElement)
        .value,
    ).toBe("25");
    expect(dirty).toHaveBeenLastCalledWith(false);
  });
  it("retains menu, login and footer previews without applying a preview choice to the panel", async () => {
    mount();
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    const preview = screen.getByRole("region", {
      name: "adminSettings.branding.preview",
    });
    const tabs = (["menu", "login", "footer"] as const).map((tab) =>
      within(preview).getByRole("button", {
        name: `adminSettings.branding.previewViews.${tab}`,
      }),
    );
    expect(tabs[0].getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(tabs[1]);
    expect(tabs[1].getAttribute("aria-pressed")).toBe("true");
    expect(within(preview).getByText("auth.login.title")).toBeTruthy();
    fireEvent.click(tabs[2]);
    expect(tabs[2].getAttribute("aria-pressed")).toBe("true");
    expect(
      within(preview).getByText("adminSettings.branding.footerPreviewHelp"),
    ).toBeTruthy();
    for (const link of createDefaultPanelFooterLinks())
      expect(
        within(preview).getByText(
          `adminSettings.branding.footerLabels.${link.kind}`,
        ),
      ).toBeTruthy();
    fireEvent.click(tabs[0]);
    expect(tabs[0].getAttribute("aria-pressed")).toBe("true");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("renders an untrusted draft name as text in every preview and refuses to save HTML", async () => {
    mount();
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    const payload = "<img src=x onerror=alert(1)>";
    fireEvent.change(input, { target: { value: payload } });
    fireEvent.change(
      screen.getByLabelText("adminSettings.branding.shortName"),
      { target: { value: "" } },
    );
    const preview = screen.getByRole("region", {
      name: "adminSettings.branding.preview",
    });
    const summary = screen
      .getByRole("heading", {
        name: "adminSettings.personalization.editor.summary",
      })
      .closest("section")!;
    expect(within(summary).getAllByText(payload).length).toBeGreaterThan(0);
    for (const tab of ["menu", "login", "footer"]) {
      fireEvent.click(
        within(preview).getByRole("button", {
          name: `adminSettings.branding.previewViews.${tab}`,
        }),
      );
      if (tab !== "footer") expect(preview.textContent).toContain(payload);
      expect(preview.querySelector('img[src="x"],script,[onerror]')).toBeNull();
    }
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText("adminSettings.branding.invalidName");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("loads filled defaults and restores them only when explicitly requested", async () => {
    mocks.get.mockResolvedValue({
      ...DEFAULT_PANEL_BRANDING,
      shortName: null,
      footerLinks: [],
    });
    mount();
    const short = (await screen.findByLabelText(
      "adminSettings.branding.shortName",
    )) as HTMLInputElement;
    await waitFor(() => expect(short.disabled).toBe(false));
    const help = screen.getByLabelText(
      "adminSettings.branding.footerLabels.help",
    ) as HTMLInputElement;
    expect(short.value).toBe("");
    expect(help.value).toBe("");
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.branding.restoreShortName",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.branding.restoreFooterLinks",
      }),
    );
    expect(short.value).toBe("Tyravex");
    for (const link of createDefaultPanelFooterLinks())
      expect(
        (
          screen.getByLabelText(
            `adminSettings.branding.footerLabels.${link.kind}`,
          ) as HTMLInputElement
        ).value,
      ).toBe(link.url);
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.change(short, { target: { value: "" } });
    for (const link of createDefaultPanelFooterLinks())
      fireEvent.change(
        screen.getByLabelText(
          `adminSettings.branding.footerLabels.${link.kind}`,
        ),
        { target: { value: "" } },
      );
    expect(help.value).toBe("");
    expect(short.value).toBe("");
  });
  it("shows Tyravex and all three project links as real initial values", async () => {
    mount();
    const short = (await screen.findByLabelText(
      "adminSettings.branding.shortName",
    )) as HTMLInputElement;
    await waitFor(() => expect(short.disabled).toBe(false));
    expect(short.value).toBe("Tyravex");
    for (const link of createDefaultPanelFooterLinks())
      expect(
        (
          screen.getByLabelText(
            `adminSettings.branding.footerLabels.${link.kind}`,
          ) as HTMLInputElement
        ).value,
      ).toBe(link.url);
  });
  it("saves a short name, background dimming and footer links together with the branding draft", async () => {
    mount();
    const name = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(name.disabled).toBe(false));
    fireEvent.change(
      screen.getByLabelText("adminSettings.branding.shortName"),
      { target: { value: "Short" } },
    );
    fireEvent.change(
      screen.getByLabelText("adminSettings.branding.footerLabels.help"),
      { target: { value: "https://example.com/help" } },
    );
    const file = new File(["png"], "background.png", { type: "image/png" });
    fireEvent.change(
      screen.getAllByLabelText("adminSettings.branding.chooseImage")[2],
      { target: { files: [file] } },
    );
    const dim = screen.getByLabelText(
      "adminSettings.branding.dim",
    ) as HTMLInputElement;
    await waitFor(() => expect(dim.disabled).toBe(false));
    fireEvent.change(dim, { target: { value: "75" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        expect.objectContaining({
          shortName: "Short",
          loginBackgroundHash: "a".repeat(64),
          loginBackgroundDim: 75,
          footerLinks: createDefaultPanelFooterLinks().map((link) =>
            link.kind === "help"
              ? { ...link, url: "https://example.com/help" }
              : link,
          ),
        }),
        expect.any(AbortSignal),
      ),
    );
    expect(mocks.upload).toHaveBeenCalledWith(
      "background",
      file,
      expect.any(AbortSignal),
    );
  });

  it("shows name guidance through the info button and restores the default with a visible action", async () => {
    mount();
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    expect(
      screen.queryByText("adminSettings.branding.attributionHelp"),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "adminSettings.branding.nameInfo" }),
    );
    expect(screen.getByRole("tooltip").textContent).toBe(
      "adminSettings.branding.attributionHelp",
    );
    fireEvent.change(input, { target: { value: "Other brand" } });
    expect(screen.getByText("11/60")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.branding.restoreName",
      }),
    );
    expect(input.value).toBe("Tyravex");
  });
  it("previews locally, uploads on save, and updates the footer and browser icon", async () => {
    const dirty = vi.fn();
    mount(dirty);
    const name = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(name.disabled).toBe(false));
    fireEvent.change(name, { target: { value: "Nebula" } });
    const pickers = screen.getAllByLabelText(
      "adminSettings.branding.chooseImage",
    );
    const file = new File(["png"], "icon.png", { type: "image/png" });
    fireEvent.change(pickers[1], { target: { files: [file] } });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(dirty).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        {
          panelName: "Nebula",
          logoHash: null,
          iconHash: "a".repeat(64),
          expectedUpdatedAt: null,
          shortName: "Tyravex",
          loginBackgroundHash: null,
          loginBackgroundDim: 65,
          footerLinks: createDefaultPanelFooterLinks(),
        },
        expect.any(AbortSignal),
      ),
    );
    expect(mocks.upload).toHaveBeenCalledWith(
      "icon",
      file,
      expect.any(AbortSignal),
    );
    await screen.findByText("adminSettings.branding.saved");
    expect(document.title).toBe("Nebula");
    expect(
      document.head.querySelector('link[rel="icon"]')?.getAttribute("href"),
    ).toBe(`/branding/assets/icon/${"a".repeat(64)}?size=32`);
    expect(screen.getAllByText(/Powered by/).length).toBeGreaterThan(0);
    expect(dirty).toHaveBeenLastCalledWith(false);
  });

  it("prevents edits with read-only settings permission", async () => {
    mocks.canManage = false;
    mount();
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await screen.findByText("adminSettings.branding.readOnly");
    expect(input.disabled).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "adminSettings.personalization.editor.useDefaults",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.personalization.editor.useDefaults",
      }),
    );
    for (const picker of screen.getAllByLabelText(
      "adminSettings.branding.chooseImage",
    ))
      expect((picker as HTMLInputElement).disabled).toBe(true);
    fireEvent.drop(
      screen.getByRole("button", { name: "adminSettings.branding.logoPicker" }),
      {
        dataTransfer: {
          files: [new File(["png"], "logo.png", { type: "image/png" })],
        },
      },
    );
    expect(input.value).toBe("Tyravex");
    expect(
      (screen.getByRole("button", { name: "common.save" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("rejects unsupported image files without uploading or losing name edits", async () => {
    mount();
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "Nebula" } });
    fireEvent.change(
      screen.getAllByLabelText("adminSettings.branding.chooseImage")[0],
      {
        target: {
          files: [new File(["svg"], "logo.svg", { type: "image/svg+xml" })],
        },
      },
    );
    await screen.findByText("adminSettings.branding.invalidImage");
    expect(input.value).toBe("Nebula");
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("preserves unsaved changes when another administrator has already saved", async () => {
    mocks.save.mockRejectedValue({
      isAxiosError: true,
      response: { data: { message: "BRANDING_SETTINGS_CHANGED" }, status: 409 },
    });
    const dirty = vi.fn();
    mount(dirty);
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "Nebula" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText("adminSettings.branding.conflict");
    expect(input.value).toBe("Nebula");
    expect(dirty).toHaveBeenLastCalledWith(true);
  });

  it("discards changes without changing the active global brand", async () => {
    const dirty = vi.fn();
    mount(dirty);
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "Other" } });
    fireEvent.click(
      screen.getByRole("button", { name: "adminSettings.branding.discard" }),
    );
    expect(input.value).toBe("Tyravex");
    expect(dirty).toHaveBeenLastCalledWith(false);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(document.title).toBe("Tyravex");
  });

  it("loads history and storage only after their sections are opened", async () => {
    mount();
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());
    expect(mocks.history).not.toHaveBeenCalled();
    expect(mocks.storage).not.toHaveBeenCalled();
    const history = screen
      .getByText("adminSettings.branding.history.title")
      .closest("details")!;
    history.open = true;
    fireEvent(history, new Event("toggle"));
    await screen.findByText("Earlier branding");
    expect(mocks.history).toHaveBeenCalled();
    expect(mocks.storage).not.toHaveBeenCalled();
  });

  it("previews a history revision and restores it using the current concurrency token", async () => {
    mount();
    await waitFor(() =>
      expect(
        (
          screen.getByLabelText(
            "adminSettings.branding.name",
          ) as HTMLInputElement
        ).disabled,
      ).toBe(false),
    );
    const history = screen
      .getByText("adminSettings.branding.history.title")
      .closest("details")!;
    history.open = true;
    fireEvent(history, new Event("toggle"));
    fireEvent.click(
      await screen.findByRole("button", {
        name: "adminSettings.branding.history.preview",
      }),
    );
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("adminSettings.branding.history.confirmation"),
    ).toBeTruthy();
    expect(mocks.restore).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "adminSettings.branding.history.restore",
      }),
    );
    await waitFor(() =>
      expect(mocks.restore).toHaveBeenCalledWith(
        "history-1",
        null,
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByLabelText(
            "adminSettings.branding.name",
          ) as HTMLInputElement
        ).value,
      ).toBe("Earlier branding"),
    );
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it.each(["dirty", "read-only"])(
    "does not restore a revision for a %s form",
    async (mode) => {
      mocks.canManage = mode !== "read-only";
      mount();
      await waitFor(() => expect(mocks.get).toHaveBeenCalled());
      await screen.findByText(
        "adminSettings.personalization.editor.savedState",
      );
      if (mode === "dirty")
        fireEvent.change(screen.getByLabelText("adminSettings.branding.name"), {
          target: { value: "Unsaved" },
        });
      const history = screen
        .getByText("adminSettings.branding.history.title")
        .closest("details")!;
      history.open = true;
      fireEvent(history, new Event("toggle"));
      fireEvent.click(
        await screen.findByRole("button", {
          name: "adminSettings.branding.history.preview",
        }),
      );
      const restore = within(screen.getByRole("dialog")).getByRole("button", {
        name: "adminSettings.branding.history.restore",
      }) as HTMLButtonElement;
      expect(restore.disabled).toBe(true);
      fireEvent.click(restore);
      expect(mocks.restore).not.toHaveBeenCalled();
      if (mode === "dirty")
        expect(
          (
            screen.getByLabelText(
              "adminSettings.branding.name",
            ) as HTMLInputElement
          ).value,
        ).toBe("Unsaved");
    },
  );

  it("requires explicit confirmation before cleaning unused images", async () => {
    mount();
    await screen.findByText("adminSettings.personalization.editor.savedState");
    const storage = screen
      .getByText("adminSettings.branding.storage.title")
      .closest("details")!;
    storage.open = true;
    fireEvent(storage, new Event("toggle"));
    const cleanupButton = await screen.findByRole("button", {
      name: "adminSettings.branding.storage.cleanup",
    });
    fireEvent.click(cleanupButton);
    expect(mocks.cleanupStorage).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "common.cancel",
      }),
    );
    expect(mocks.cleanupStorage).not.toHaveBeenCalled();
    fireEvent.click(cleanupButton);
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "adminSettings.branding.storage.cleanup",
      }),
    );
    await waitFor(() => expect(mocks.cleanupStorage).toHaveBeenCalledTimes(1));
    await screen.findByText("adminSettings.branding.storage.completed");
  });

  it("merges a conflicting draft only after review and saves with the refreshed token", async () => {
    mocks.save.mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { message: "BRANDING_SETTINGS_CHANGED" }, status: 409 },
    });
    mount();
    await screen.findByText("adminSettings.personalization.editor.savedState");
    fireEvent.change(screen.getByLabelText("adminSettings.branding.name"), {
      target: { value: "My draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText("adminSettings.branding.conflict");
    const remote = {
      ...DEFAULT_PANEL_BRANDING,
      panelName: "Remote",
      shortName: "Remote short",
      updatedAt: "2026-12-18T12:00:00.000Z",
    };
    mocks.get.mockResolvedValueOnce(remote);
    fireEvent.click(
      screen.getByRole("button", {
        name: "adminSettings.branding.conflictReview.reload",
      }),
    );
    const apply = (await screen.findByRole("button", {
      name: "adminSettings.branding.conflictReview.apply",
    })) as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    expect(
      (screen.getByLabelText("adminSettings.branding.name") as HTMLInputElement)
        .value,
    ).toBe("My draft");
    fireEvent.click(
      screen.getByRole("radio", {
        name: /adminSettings.branding.conflictReview.local/,
      }),
    );
    fireEvent.click(apply);
    expect(
      (screen.getByLabelText("adminSettings.branding.name") as HTMLInputElement)
        .value,
    ).toBe("My draft");
    expect(
      (
        screen.getByLabelText(
          "adminSettings.branding.shortName",
        ) as HTMLInputElement
      ).value,
    ).toBe("Remote short");
    expect(mocks.save).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          panelName: "My draft",
          shortName: "Remote short",
          expectedUpdatedAt: remote.updatedAt,
        }),
        expect.any(AbortSignal),
      ),
    );
  });
});
