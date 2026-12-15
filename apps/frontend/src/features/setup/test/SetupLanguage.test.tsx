// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import en from "@/shared/i18n/locales/en/setup.json";
import pl from "@/shared/i18n/locales/pl/setup.json";
import { LANGUAGE_STORAGE_KEY } from "@/shared/i18n/model/languageStorage";
import { api } from "@/shared/api/client";
import { SetupPage } from "../ui/SetupPage";
import { SetupBoundary } from "../ui/SetupBoundary";

const mocks = vi.hoisted(() => ({ status: vi.fn(), checks: vi.fn() }));
vi.mock("../api/setup.api", () => ({
  setupStatus: mocks.status,
  setupChecks: mocks.checks,
  finishSetup: vi.fn(),
}));
beforeEach(() => {
  localStorage.clear();
  mocks.status.mockResolvedValue({
    required: true,
    ready: false,
    defaultLanguage: "en",
    timeZone: "UTC",
  });
  mocks.checks.mockResolvedValue({
    ready: true,
    checks: [{ key: "database", status: "passed" }],
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function translations() {
  const instance = createInstance();
  await instance
    .use(initReactI18next)
    .init({
      resources: { en: { translation: en }, pl: { translation: pl } },
      lng: "en",
      fallbackLng: "en",
      interpolation: { escapeValue: false },
    });
  return instance;
}
it("switches real setup translations using flags without API language requests or losing entered Owner data", async () => {
  const instance = await translations();
  const request = vi.spyOn(api, "get");
  const { container } = render(
    <I18nextProvider i18n={instance}>
      <SetupPage />
    </I18nextProvider>,
  );
  fireEvent.change(screen.getByLabelText(en.setup.token), {
    target: { value: "ab".repeat(32) },
  });
  fireEvent.click(screen.getByRole("button", { name: en.setup.check }));
  await screen.findByText(en.setup.passed);
  fireEvent.click(screen.getByRole("button", { name: en.setup.next }));
  fireEvent.change(screen.getByLabelText(en.setup.username), {
    target: { value: "preview-owner" },
  });
  fireEvent.change(screen.getByLabelText(en.setup.password), {
    target: { value: "private-test-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: en.setup.language }));
  expect(container.querySelector(".fi-pl")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Polski" }));
  await screen.findByRole("heading", { name: pl.setup.title });
  expect(
    (screen.getByLabelText(pl.setup.username) as HTMLInputElement).value,
  ).toBe("preview-owner");
  expect(
    (screen.getByLabelText(pl.setup.password) as HTMLInputElement).value,
  ).toBe("private-test-password");
  expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("pl");
  expect(localStorage.length).toBe(1);
  expect(request).not.toHaveBeenCalled();
  expect(container.querySelector("header .fi-pl")).toBeTruthy();
});
it("restores saved Polish before displaying the wizard even when the fresh backend defaults to English", async () => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, "pl");
  const instance = await translations();
  render(
    <I18nextProvider i18n={instance}>
      <SetupBoundary>
        <div>normal application</div>
      </SetupBoundary>
    </I18nextProvider>,
  );
  await screen.findByRole("heading", { name: pl.setup.title });
  expect(screen.queryByText("normal application")).toBeNull();
  expect(
    screen.getByRole("button", { name: pl.setup.language }).textContent,
  ).toContain("Polski");
});
it("closes the language menu with Escape and returns keyboard focus to the trigger", async () => {
  const instance = await translations();
  render(
    <I18nextProvider i18n={instance}>
      <SetupPage />
    </I18nextProvider>,
  );
  const trigger = screen.getByRole("button", { name: en.setup.language });
  fireEvent.click(trigger);
  expect(screen.getByRole("button", { name: "Polski" })).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Polski" })).toBeNull(),
  );
  expect(document.activeElement).toBe(trigger);
});
