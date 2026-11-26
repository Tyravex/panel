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
import {
  DEFAULT_PANEL_BRANDING,
  createDefaultPanelFooterLinks,
} from "@shared/types";
import { BrandingSettingsCard } from "../BrandingSettingsCard";
import { BrandingProvider } from "@/app/providers/BrandingProvider";
import { Footer } from "@/widgets/footer/Footer";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  upload: vi.fn(),
  save: vi.fn(),
  canManage: true,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/app/store/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      user: {
        permissions: mocks.canManage
          ? ["settings:read", "settings:manage"]
          : ["settings:read"],
      },
    }),
}));
vi.mock("../../api/brandingSettings.api", () => ({
  brandingSettingsApi: {
    get: mocks.get,
    upload: mocks.upload,
    save: mocks.save,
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
        <BrandingProvider>
          <BrandingSettingsCard onDirtyChange={onDirtyChange} />
          <Footer />
        </BrandingProvider>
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
      ),
    );
    expect(mocks.upload).toHaveBeenCalledWith("background", file);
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
      expect(mocks.save).toHaveBeenCalledWith({
        panelName: "Nebula",
        logoHash: null,
        iconHash: "a".repeat(64),
        expectedUpdatedAt: null,
        shortName: "Tyravex",
        loginBackgroundHash: null,
        loginBackgroundDim: 65,
        footerLinks: createDefaultPanelFooterLinks(),
      }),
    );
    expect(mocks.upload).toHaveBeenCalledWith("icon", file);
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
      (screen.getByRole("button", { name: "common.save" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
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
});
