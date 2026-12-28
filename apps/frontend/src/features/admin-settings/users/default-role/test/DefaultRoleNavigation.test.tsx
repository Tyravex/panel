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
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { UnsavedChangesProvider } from "@/app/providers/UnsavedChangesProvider";
import { AdminSettingsPage } from "@/pages/admin/settings/AdminSettingsPage";
import { AdminDefaultRolePage } from "@/pages/admin/settings/users/AdminDefaultRolePage";
import { AdminAccountsPage } from "@/pages/admin/settings/accounts/AdminAccountsPage";
import { adminRoute } from "@/app/router/routeFactory";
import {
  ADMIN_SETTINGS_READ_PERMISSIONS,
  defaultRoleSettingsPath,
  usersSettingsPath,
} from "../../../config/settingsNavigation";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  eligible: vi.fn(),
  save: vi.fn(),
  registrationGet: vi.fn(),
  registrationSave: vi.fn(),
  translate: (key: string) => key,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mocks.translate }),
}));
vi.mock("../api/defaultRole.api", () => ({
  getDefaultRoleApi: mocks.get,
  getEligibleDefaultRolesApi: mocks.eligible,
  updateDefaultRoleApi: mocks.save,
}));
vi.mock("../../../api/registrationSettings.api", () => ({
  getRegistrationSettingsApi: mocks.registrationGet,
  updateRegistrationSettingsApi: mocks.registrationSave,
}));
const guest = { id: "guest", name: "Guest" },
  member = { id: "member", name: "Member" };
let current = guest;
const permissions = [
  "settings:read",
  "settings:manage",
  "user:manage",
  "system:read",
];
beforeEach(() => {
  vi.resetAllMocks();
  current = guest;
  mocks.get.mockImplementation(() => Promise.resolve({ data: current }));
  mocks.eligible.mockResolvedValue({ data: [guest, member] });
  mocks.save.mockImplementation((id: string) => {
    current = id === member.id ? member : guest;
    return Promise.resolve({ data: current });
  });
  mocks.registrationGet.mockResolvedValue({
    data: { registrationEnabled: false },
  });
  mocks.registrationSave.mockResolvedValue({
    data: { registrationEnabled: true },
  });
});
afterEach(() => {
  cleanup();
  useAuthStore.getState().logout();
});
function mount(path = usersSettingsPath, grants = permissions) {
  useAuthStore.getState().setUser({
    id: 7,
    username: "operator",
    roles: ["Administrator"],
    permissions: grants,
  } as User);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        element: (
          <UnsavedChangesProvider>
            <Outlet />
          </UnsavedChangesProvider>
        ),
        children: [
          adminRoute(
            "/admin/settings",
            ADMIN_SETTINGS_READ_PERMISSIONS,
            <AdminSettingsPage />,
            "any",
          ),
          adminRoute(
            defaultRoleSettingsPath,
            "settings:read",
            <AdminDefaultRolePage />,
          ),
          adminRoute(
            usersSettingsPath,
            ["settings:read", "security:read"],
            <AdminAccountsPage />,
            "any",
          ),
          { path: "/admin", element: <div>administration-home</div> },
          {
            path: "/admin/settings/system",
            element: <div>system-settings</div>,
          },
          {
            path: "/admin/settings/system/mail",
            element: <div>mail-settings</div>,
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const warns = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("Default role overview and separate editor", () => {
  it("shows the saved role without loading a form, and keeps registration in its original position", async () => {
    const router = mount();
    expect(await screen.findByText(guest.name)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(
      screen.getByRole("switch", { name: "adminSettings.registrationTitle" }),
    ).toBeTruthy();
    expect(mocks.eligible).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("link", {
        name: "adminSettings.defaultRoleOverview.edit",
      }),
    );
    await screen.findByRole("combobox");
    expect(router.state.location.pathname).toBe(defaultRoleSettingsPath);
    expect(mocks.registrationSave).not.toHaveBeenCalled();
  });
  it("protects unsaved edits and refreshes the summary after an explicit save", async () => {
    const router = mount(defaultRoleSettingsPath);
    const select = await screen.findByRole("combobox");
    expect(warns()).toBe(false);
    fireEvent.change(select, { target: { value: member.id } });
    expect(warns()).toBe(true);
    fireEvent.click(
      screen.getByRole("link", {
        name: "adminSettings.defaultRoleOverview.back",
      }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "common.cancel",
      }),
    );
    expect(router.state.location.pathname).toBe(defaultRoleSettingsPath);
    expect((select as HTMLSelectElement).value).toBe(member.id);
    fireEvent.click(
      screen.getByRole("button", { name: "adminSettings.defaultRoleSave" }),
    );
    await waitFor(() => expect(warns()).toBe(false));
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith(member.id);
    fireEvent.click(
      screen.getByRole("link", {
        name: "adminSettings.defaultRoleOverview.back",
      }),
    );
    expect(await screen.findByText(member.name)).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mocks.registrationSave).not.toHaveBeenCalled();
  });
  it("provides read-only details without offering a save action", async () => {
    mount(usersSettingsPath, ["settings:read"]);
    fireEvent.click(
      await screen.findByRole("link", {
        name: "adminSettings.defaultRoleOverview.details",
      }),
    );
    expect(
      ((await screen.findByRole("combobox")) as HTMLSelectElement).disabled,
    ).toBe(true);
    expect(
      screen.queryByRole("button", { name: "adminSettings.defaultRoleSave" }),
    ).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("keeps the System category reachable for mail-only administrators without opening account settings", async () => {
    mount("/admin/settings?tab=system", ["mail:read"]);
    expect(await screen.findByText("system-settings")).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
  });
  it("rejects direct access to the default-role page without settings:read", async () => {
    mount(defaultRoleSettingsPath, ["mail:read"]);
    expect(await screen.findByText("administration-home")).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.eligible).not.toHaveBeenCalled();
  });
  it("preserves the existing immediate registration toggle", async () => {
    mount();
    const toggle = await screen.findByRole("switch", {
      name: "adminSettings.registrationTitle",
    });
    await screen.findByText("adminSettings.disabled");
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(mocks.registrationSave).toHaveBeenCalledExactlyOnceWith(true),
    );
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
