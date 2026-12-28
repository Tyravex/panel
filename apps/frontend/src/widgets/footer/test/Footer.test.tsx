// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { DEFAULT_PANEL_BRANDING, type PanelBranding } from "@shared/types";
import { PanelBrandingContext } from "@/shared/branding/branding";
import { FooterContent } from "@/shared/ui/footer";
import en from "@/shared/i18n/locales/en/common.json";
import pl from "@/shared/i18n/locales/pl/common.json";
import { Footer } from "..";

afterEach(cleanup);
async function mount(
  branding: PanelBranding = DEFAULT_PANEL_BRANDING,
  language = "pl",
) {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    resources: { en: { translation: en }, pl: { translation: pl } },
    interpolation: { escapeValue: false },
  });
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <PanelBrandingContext.Provider value={branding}>
          <Footer />
        </PanelBrandingContext.Provider>
      </MemoryRouter>
    </I18nextProvider>,
  );
}
it("shows the standard translated copyright and no attribution for default branding", async () => {
  await mount();
  expect(
    screen.getByText(
      `© ${new Date().getFullYear()} Tyravex. Wszelkie prawa zastrzeżone.`,
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/Powered by/)).toBeNull();
  expect(screen.getByRole("contentinfo")).toBeTruthy();
});
it("resolves legacy API documentation links and preserves customized destinations", async () => {
  await mount({
    ...DEFAULT_PANEL_BRANDING,
    footerLinks: [
      {
        kind: "documentation",
        url: "https://github.com/Tyravex/panel/tree/main/docs",
      },
      { kind: "help", url: "/support" },
      { kind: "contact", url: "https://contact.example.org/" },
    ],
  });
  const links = screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
  expect(links).toContain("https://github.com/Tyravex/docs");
  expect(links).toContain("/support");
  expect(links).toContain("https://contact.example.org/");
  expect(links).not.toContain(
    "https://github.com/Tyravex/panel/tree/main/docs",
  );
});
it.each([
  { panelName: "Nebula" },
  { shortName: "Hosting" },
  { logoHash: "a".repeat(64) },
  { iconHash: "b".repeat(64) },
  { loginBackgroundHash: "c".repeat(64) },
])(
  "adds attribution for personalization even if an older API returned a false flag: %p",
  async (change) => {
    await mount({ ...DEFAULT_PANEL_BRANDING, ...change, showPoweredBy: false });
    const attribution = screen.getByText(/Powered by/);
    expect(attribution.querySelector("strong")?.textContent).toBe("Tyravex");
  },
);
it("does not display attribution solely because a stale API flag is true", async () => {
  await mount({ ...DEFAULT_PANEL_BRANDING, showPoweredBy: true });
  expect(screen.queryByText(/Powered by/)).toBeNull();
});
it("uses the same rule for an unsaved image preview and removes attribution after reverting it", () => {
  const view = render(
    <FooterContent
      branding={{ ...DEFAULT_PANEL_BRANDING, logoUrl: "blob:local-preview" }}
      includeLinks={false}
      preview
    />,
  );
  expect(screen.getByText(/Powered by/)).toBeTruthy();
  view.rerender(
    <FooterContent
      branding={DEFAULT_PANEL_BRANDING}
      includeLinks={false}
      preview
    />,
  );
  expect(screen.queryByText(/Powered by/)).toBeNull();
});
it("keeps the standard English copyright in the English layout", async () => {
  await mount(DEFAULT_PANEL_BRANDING, "en");
  expect(
    screen.getByText(
      `© ${new Date().getFullYear()} Tyravex. All rights reserved.`,
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/Powered by/)).toBeNull();
});
