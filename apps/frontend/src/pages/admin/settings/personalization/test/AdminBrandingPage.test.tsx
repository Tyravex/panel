// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PANEL_BRANDING } from "@shared/types";
import { UnsavedChangesProvider } from "@/app/providers/UnsavedChangesProvider";
import { PersonalizationOverview } from "@/features/admin-settings/personalization/PersonalizationOverview";
import { AdminBrandingPage } from "../AdminBrandingPage";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => {
  const state = {
    sessionVersion: 0,
    user: { id: 7, permissions: ["settings:read", "settings:manage"] },
  };
  return {
    useAuthStore: Object.assign(
      (selector: (value: unknown) => unknown) => selector(state),
      { getState: () => state },
    ),
  };
});
vi.mock("@/features/admin-settings/branding/api/brandingSettings.api", () => ({
  brandingSettingsApi: { get: () => Promise.resolve(DEFAULT_PANEL_BRANDING) },
}));
afterEach(cleanup);
describe("Personalization pages", () => {
  it("protects drafts when leaving the editor and returns to the overview after discarding", async () => {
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
            {
              path: "/admin/settings/personalization/branding",
              element: <AdminBrandingPage />,
            },
            {
              path: "/admin/settings/personalization",
              element: <PersonalizationOverview />,
            },
          ],
        },
      ],
      { initialEntries: ["/admin/settings/personalization/branding"] },
    );
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const input = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { value: "Unsaved company" } });
    fireEvent.click(
      screen.getByRole("link", { name: "adminSettings.personalization.back" }),
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "common.cancel",
      }),
    );
    expect(input.value).toBe("Unsaved company");
    expect(router.state.location.pathname).toBe(
      "/admin/settings/personalization/branding",
    );
    fireEvent.click(
      screen.getByRole("link", { name: "adminSettings.personalization.back" }),
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "common.unsaved.discard",
      }),
    );
    const restored = (await screen.findByLabelText(
      "adminSettings.branding.name",
    )) as HTMLInputElement;
    await waitFor(() => expect(restored.disabled).toBe(false));
    expect(restored.value).toBe("Tyravex");
    expect(router.state.location.pathname).toBe(
      "/admin/settings/personalization",
    );
    expect(
      screen
        .getByRole("link", {
          name: "adminSettings.personalization.manageThemes",
        })
        .getAttribute("href"),
    ).toBe("/admin/settings/personalization/themes");
    expect(
      screen
        .getByRole("link", {
          name: "adminSettings.personalization.myAppearance",
        })
        .getAttribute("href"),
    ).toBe("/settings?tab=appearance");
  });
});
