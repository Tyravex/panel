// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { SettingsPage } from "..";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/features/notifications/components/NotificationSettings", () => ({
  NotificationSettings: () => <p>Notification preferences</p>,
}));
vi.mock("@/features/themes/ThemeSelector", () => ({
  ThemeSelector: () => <p>Available themes</p>,
}));
vi.mock(
  "@/features/user-settings/appearance/components/ServiceAppearanceSettings",
  () => ({ ServiceAppearanceSettings: () => <p>Service appearance</p> }),
);
vi.mock(
  "@/features/user-settings/session/components/SessionTimeoutSettings",
  () => ({ SessionTimeoutSettings: () => <p>Session timeout</p> }),
);
afterEach(cleanup);

it("opens a saved session tab link on the dedicated preferences page", async () => {
  const router = createMemoryRouter(
    [
      { path: "/settings", element: <SettingsPage /> },
      {
        path: "/settings/preferences",
        element: <SettingsPage section="preferences" />,
      },
    ],
    { initialEntries: ["/settings?tab=session"] },
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByText("Session timeout")).toBeTruthy();
  expect(screen.queryByText("Notification preferences")).toBeNull();
  expect(screen.queryByRole("navigation")).toBeNull();
});

it("keeps panel themes and service appearance together on their own page", () => {
  const router = createMemoryRouter(
    [
      {
        path: "/settings/appearance",
        element: <SettingsPage section="appearance" />,
      },
    ],
    { initialEntries: ["/settings/appearance"] },
  );
  render(<RouterProvider router={router} />);
  expect(screen.getByText("Available themes")).toBeTruthy();
  expect(screen.getByText("Service appearance")).toBeTruthy();
  expect(screen.queryByText("Session timeout")).toBeNull();
});
