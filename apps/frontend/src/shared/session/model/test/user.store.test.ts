// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import type { SessionUser } from "../types";

const { persist, changeLanguage } = vi.hoisted(() => ({
  persist: vi.fn(),
  changeLanguage: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/shared/session/api/updatePreferences", () => ({
  updatePreferences: persist,
}));
vi.mock("@/shared/i18n", () => ({
  default: { resolvedLanguage: "en", changeLanguage },
  getSavedLanguage: () => "en",
  LANGUAGE_STORAGE_KEY: "test-language",
}));
vi.mock("@/shared/i18n/model/availableLanguages", () => ({
  getAvailableLanguages: async () => [{ code: "en" }, { code: "pl" }],
  resolveActiveLanguage: (language: string) => language,
}));

const account = (id: number, language = "en") =>
  ({ id, language, avatar: null }) as SessionUser;

beforeEach(() => {
  vi.resetModules();
  persist.mockReset().mockResolvedValue(undefined);
  changeLanguage.mockClear();
  localStorage.clear();
});

it("keeps the native plugin entry point on the same account store and persists language changes", async () => {
  const { useUser } = await import("../user.store");
  const compatibility = await import("@/shared/store/user");
  expect(compatibility.useUser).toBe(useUser);
  useUser.getState().setUser(account(1));
  await useUser.getState().updateLanguage("pl");
  expect(persist).toHaveBeenCalledExactlyOnceWith({ language: "pl" });
  expect(useUser.getState()).toMatchObject({
    language: "pl",
    activeLanguage: "pl",
    user: { id: 1, language: "pl" },
  });
  expect(localStorage.getItem("test-language")).toBe("pl");
});

it("restores the previous language when saving the preference fails", async () => {
  const { useUser } = await import("../user.store");
  const failure = new Error("Unavailable");
  const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    useUser.getState().setUser(account(1));
    persist.mockRejectedValueOnce(failure);
    await expect(useUser.getState().updateLanguage("pl")).rejects.toBe(failure);
    expect(useUser.getState()).toMatchObject({
      language: "en",
      activeLanguage: "en",
      user: { language: "en" },
    });
    expect(localStorage.getItem("test-language")).toBe("en");
  } finally {
    errorLog.mockRestore();
  }
});

it("does not apply an old account preference response to a new session", async () => {
  const { useUser } = await import("../user.store");
  let finishSave!: () => void;
  persist.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishSave = resolve;
      }),
  );
  useUser.getState().setUser(account(1));
  const pending = useUser.getState().updateLanguage("pl");
  await vi.waitFor(() => expect(persist).toHaveBeenCalledOnce());
  useUser.getState().setUser(account(2));
  finishSave();
  await pending;
  await useUser.getState().syncActiveLanguage();
  expect(useUser.getState()).toMatchObject({
    language: "en",
    activeLanguage: "en",
    user: { id: 2, language: "en" },
  });
});
