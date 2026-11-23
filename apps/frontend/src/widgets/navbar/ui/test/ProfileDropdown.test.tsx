// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import plNavbar from "@/shared/i18n/locales/pl/Navbar.json";
import enNavbar from "@/shared/i18n/locales/en/Navbar.json";
import plProfile from "@/shared/i18n/locales/pl/profile.json";
import enProfile from "@/shared/i18n/locales/en/profile.json";
import { ProfileDropdown } from "../ProfileDropdown";
vi.mock("@/app/store/auth.store", () => ({
  useAuthStore: (selector: (state: unknown) => unknown) =>
    selector({
      user: {
        username: "admin",
        email: "admin@example.invalid",
        roles: ["Owner"],
      },
    }),
}));
vi.mock("@/features/auth/model/useLogout", () => ({
  useLogout: () => ({ logout: vi.fn() }),
}));
vi.mock("../LanguageSwitcher", () => ({
  LanguageSwitcher: () => <span>Language selector</span>,
}));
afterEach(cleanup);
function Location() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}
async function mount(language: string) {
  const i18n = createInstance();
  await i18n.init({
    lng: language,
    resources: {
      pl: { translation: { ...plNavbar, ...plProfile } },
      en: { translation: { ...enNavbar, ...enProfile } },
    },
  });
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <ProfileDropdown />
        <Location />
      </MemoryRouter>
    </I18nextProvider>,
  );
}
it("translates the account menu and built-in role into Polish and opens security settings", async () => {
  await mount("pl");
  const trigger = screen.getByRole("button", { name: "Menu konta" });
  expect(screen.getByText("Właściciel")).toBeTruthy();
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog", { name: "Menu konta" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Bezpieczeństwo" }));
  expect(screen.getByText("/profile?tab=security")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("uses English account labels and restores focus when dismissed", async () => {
  await mount("en");
  const trigger = screen.getByRole("button", { name: "Account menu" });
  fireEvent.click(trigger);
  expect(screen.getByRole("button", { name: "Account details" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Profile picture" })).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
