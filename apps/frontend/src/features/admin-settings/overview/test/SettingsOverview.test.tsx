// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { SettingsOverview } from "../SettingsOverview";
import { configurationApi } from "../../system/api/configuration.api";
vi.mock("../../system/api/configuration.api", () => ({
  configurationApi: { read: vi.fn() },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => {
  vi.mocked(configurationApi.read).mockImplementation(async (section) => ({
    section,
    value: DEFAULT_CONFIGURATION[section],
    version: 0,
    updatedAt: null,
  }));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show(permissions: string[]) {
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <SettingsOverview permissions={permissions} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("only loads readiness checks and category links permitted for a mail-only administrator", async () => {
  show(["mail:read"]);
  await screen.findByText("adminSettings.workspace.notConfigured");
  expect(configurationApi.read).toHaveBeenCalledTimes(1);
  expect(vi.mocked(configurationApi.read).mock.calls[0][0]).toBe("mail");
  expect(
    screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"))
      .sort(),
  ).toEqual(["/admin/settings/system", "/admin/settings/system/mail"]);
  expect(
    screen.queryByText("adminSettings.workspace.tabs.accounts"),
  ).toBeNull();
  expect(
    screen.queryByText("adminSettings.workspace.attention.security"),
  ).toBeNull();
});
it("does not mark a failed readiness lookup as a disabled or configured feature", async () => {
  vi.mocked(configurationApi.read).mockRejectedValue(new Error("Offline"));
  show(["mail:read"]);
  await screen.findByText("adminSettings.configuration.error");
  expect(
    screen.queryByText("adminSettings.workspace.notConfigured"),
  ).toBeNull();
  expect(screen.queryByText("adminSettings.overview.disabled")).toBeNull();
});
it("exposes no categories or configuration requests when the account has no settings permissions", async () => {
  show([]);
  await waitFor(() => expect(screen.queryByRole("link")).toBeNull());
  expect(configurationApi.read).not.toHaveBeenCalled();
});
