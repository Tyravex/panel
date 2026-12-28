// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { ProfilePage } from "../ProfilePage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 1 }, sessionVersion: 1 }),
}));
vi.mock("@/features/profile/account/components/ProfileForm", () => ({
  ProfileForm: () => <section>Personal details</section>,
}));
vi.mock("@/features/profile/account/components/AccountIdentity", () => ({
  AccountIdentity: () => <section>Sign-in details</section>,
}));
vi.mock("@/features/profile/avatar/components/AvatarSettings", () => ({
  AvatarSettings: () => <section>Picture</section>,
}));
vi.mock("@/features/profile/security/components/PasswordChangeForm", () => ({
  PasswordChangeForm: () => <section>Password</section>,
}));
vi.mock("@/features/profile/security/components/MfaSettings", () => ({
  MfaSettings: () => <section>2FA</section>,
}));
afterEach(cleanup);

it("shows all account cards together without a second navigation menu", () => {
  const router = createMemoryRouter(
    [{ path: "/profile", element: <ProfilePage /> }],
    { initialEntries: ["/profile"] },
  );
  render(<RouterProvider router={router} />);
  for (const card of [
    "Picture",
    "Personal details",
    "Sign-in details",
    "Password",
    "2FA",
  ])
    expect(screen.getByText(card)).toBeTruthy();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(screen.queryByRole("tablist")).toBeNull();
});

it("redirects the old appearance bookmark to the dedicated settings page", async () => {
  const router = createMemoryRouter(
    [
      { path: "/profile", element: <ProfilePage /> },
      { path: "/settings/appearance", element: <h1>Appearance settings</h1> },
    ],
    { initialEntries: ["/profile?tab=appearance"] },
  );
  render(<RouterProvider router={router} />);
  expect(
    await screen.findByRole("heading", { name: "Appearance settings" }),
  ).toBeTruthy();
});
