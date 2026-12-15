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
import { LanguageSwitcher } from "../LanguageSwitcher";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  sync: vi.fn(),
}));
vi.mock("@/shared/i18n/model/availableLanguages", () => ({
  fallbackLanguage: { code: "en", name: "English" },
  getAvailableLanguageOptions: mocks.load,
}));
vi.mock("@/shared/store/user", () => ({
  useUser: (select: (state: unknown) => unknown) =>
    select({
      activeLanguage: "en",
      updateLanguage: mocks.save,
      syncActiveLanguage: mocks.sync,
    }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue([
    { code: "en", name: "English", enabled: true },
    { code: "pl", name: "Polski", enabled: true },
    { code: "de", name: "Deutsch", enabled: false },
  ]);
  mocks.sync.mockResolvedValue(undefined);
  mocks.save.mockResolvedValue(undefined);
});

it("uses the common selector while saving authenticated preferences and blocking disabled plugins", async () => {
  render(<LanguageSwitcher />);
  await waitFor(() => expect(mocks.sync).toHaveBeenCalled());
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.ProfileDropdown.language" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Polski" }).hasAttribute("disabled"),
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: /Deutsch/ }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Polski" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledWith("pl"));
});

it("prevents repeated changes during save and exposes save errors", async () => {
  let reject!: (error: Error) => void;
  mocks.save.mockReturnValue(
    new Promise((_, no) => {
      reject = no;
    }),
  );
  render(<LanguageSwitcher />);
  await waitFor(() => expect(mocks.sync).toHaveBeenCalled());
  const trigger = screen.getByRole("button", {
    name: "Navbar.ProfileDropdown.language",
  });
  fireEvent.click(trigger);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Polski" }).hasAttribute("disabled"),
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "Polski" }));
  expect(trigger.hasAttribute("disabled")).toBe(true);
  await act(async () => {
    reject(new Error("Offline"));
  });
  expect(screen.getByRole("alert").textContent).toBe("language.saveError");
  expect(trigger.hasAttribute("disabled")).toBe(false);
});
