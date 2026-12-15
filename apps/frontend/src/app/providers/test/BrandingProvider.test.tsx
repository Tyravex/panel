// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PANEL_BRANDING } from "@shared/types";
import { BrandingProvider } from "../BrandingProvider";
import {
  PanelBrandingContext,
  PANEL_BRANDING_QUERY_KEY,
  usePanelBranding,
} from "@/shared/branding/branding";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { FooterContent } from "@/shared/ui/footer";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/shared/branding/branding.api", () => ({
  getPublicBranding: mocks.get,
  brandingAssetUrl: (path: string | null, size?: number) =>
    path ? `${path}${size ? `?size=${size}` : ""}` : null,
}));

function Consumer() {
  const { panelName } = usePanelBranding();
  return (
    <>
      <span>{panelName}</span>
      <FooterContent includeLinks={false} />
      <BrandMark />
    </>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue(DEFAULT_PANEL_BRANDING);
  document.title = "Original title";
});
afterEach(() => {
  cleanup();
  document.head
    .querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]')
    .forEach((link) => link.remove());
});

describe("Public panel branding", () => {
  it("uses defaults when the public endpoint is unavailable without retrying continuously", async () => {
    mocks.get.mockRejectedValue(new Error("Offline"));
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <BrandingProvider>
          <Consumer />
        </BrandingProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText("Tyravex")).toBeTruthy();
    await waitFor(() =>
      expect(client.getQueryState(PANEL_BRANDING_QUERY_KEY)?.status).toBe(
        "error",
      ),
    );
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Powered by/)).toBeNull();
  });

  it("updates the title, favicon, home-screen icon and attribution after saving", async () => {
    const original = document.createElement("link");
    original.rel = "icon";
    original.href = "/original.png";
    document.head.append(original);
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <BrandingProvider>
          <Consumer />
        </BrandingProvider>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(client.getQueryState(PANEL_BRANDING_QUERY_KEY)?.status).toBe(
        "success",
      ),
    );
    await act(async () =>
      client.setQueryData(PANEL_BRANDING_QUERY_KEY, {
        ...DEFAULT_PANEL_BRANDING,
        panelName: "Nebula",
        showPoweredBy: true,
        iconUrl: `/branding/assets/icon/${"a".repeat(64)}`,
      }),
    );
    await waitFor(() => expect(document.title).toBe("Nebula"));
    expect(original.getAttribute("href")).toContain("?size=32");
    expect(
      document.head
        .querySelector('link[rel="apple-touch-icon"]')
        ?.getAttribute("href"),
    ).toContain("?size=180");
    expect(screen.getByText(/Powered by/)).toBeTruthy();
    view.unmount();
    expect(document.title).toBe("Original title");
    expect(original.getAttribute("href")).toBe("/original.png");
  });

  it("falls back to the built-in mark when a custom image cannot be loaded", async () => {
    const { fireEvent } = await import("@testing-library/react");
    render(
      <PanelBrandingContext.Provider
        value={{
          ...DEFAULT_PANEL_BRANDING,
          panelName: "Nebula",
          iconUrl: "/branding/assets/icon/custom",
        }}
      >
        <BrandMark />
      </PanelBrandingContext.Provider>,
    );
    const image = screen.getByAltText("Nebula") as HTMLImageElement;
    fireEvent.error(image);
    expect(image.getAttribute("src")).toBe("/branding/tyravex-symbol.png");
  });
});
