// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EggUpdateSettingsOverview } from "../EggUpdateSettingsOverview";
const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  get: vi.fn(),
  update: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/app/store/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({
      user: { id: 7, permissions: mocks.permissions },
      sessionVersion: 0,
    }),
}));
vi.mock("../../api/eggUpdateSettings.api", () => ({
  eggUpdateSettingsApi: { get: mocks.get, update: mocks.update },
}));
const disabled = { enabled: false, intervalHours: 1, repositories: [] };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.permissions = [
    "settings:read",
    "settings:manage",
    "egg-repository:sync",
    "egg:import",
  ];
  mocks.get.mockResolvedValue(disabled);
  mocks.update.mockResolvedValue({ ...disabled, enabled: true });
});
afterEach(cleanup);
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <EggUpdateSettingsOverview />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("shows an overview and confirms activation before updating the stored flag", async () => {
  show();
  await screen.findByText("adminSettings.overview.disabled");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "adminSettings.overview.edit" })
      .getAttribute("href"),
  ).toBe("/admin/settings/eggs/automatic-updates");
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.overview.enable" }),
  );
  await screen.findByRole("dialog");
  expect(mocks.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "common.confirm" }));
  await waitFor(() =>
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith(true),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("requires all existing management permissions before offering activation", async () => {
  mocks.permissions = [
    "settings:read",
    "settings:manage",
    "egg-repository:sync",
  ];
  show();
  await screen.findByText("adminSettings.overview.disabled");
  expect(screen.queryByRole("button")).toBeNull();
  expect(
    screen.getByRole("link", { name: "adminSettings.overview.details" }),
  ).toBeTruthy();
  expect(mocks.update).not.toHaveBeenCalled();
});
