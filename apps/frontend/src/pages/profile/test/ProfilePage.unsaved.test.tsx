// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom";
import { UnsavedChangesProvider } from "@/app/providers/UnsavedChangesProvider";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { ProfilePage } from "../ProfilePage";

const mocks = vi.hoisted(() => ({ update: vi.fn(), upload: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: vi.fn() }) },
}));
vi.mock("@/features/profile/account/api/profile.api", () => ({
  updateProfileApi: mocks.update,
}));
vi.mock("@/features/profile/avatar/api/avatar.api", () => ({
  uploadAvatar: mocks.upload,
  removeAvatar: vi.fn(),
}));
vi.mock("@/features/profile/account/components/AccountIdentity", () => ({
  AccountIdentity: () => <div />,
}));
vi.mock("@/features/profile/security/components/PasswordChangeForm", () => ({
  PasswordChangeForm: () => <div />,
}));
vi.mock("@/features/profile/security/components/MfaSettings", () => ({
  MfaSettings: () => <div />,
}));

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    user: { id: 5, username: "test", firstName: "Alex", lastName: "" } as User,
    sessionVersion: 1,
  });
  URL.createObjectURL = vi.fn().mockReturnValue("blob:fixture");
  URL.revokeObjectURL = vi.fn();
  mocks.update.mockResolvedValue({
    id: 5,
    firstName: "Updated",
    lastName: null,
  });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});

it("preserves an unsaved picture when personal details are saved and still blocks navigation", async () => {
  const router = createMemoryRouter(
    [
      {
        path: "/profile",
        element: (
          <UnsavedChangesProvider>
            <ProfilePage />
            <Link to="/profile/sessions">Sessions</Link>
          </UnsavedChangesProvider>
        ),
      },
      { path: "/profile/sessions", element: <h1>Session list</h1> },
    ],
    { initialEntries: ["/profile"] },
  );
  render(<RouterProvider router={router} />);
  fireEvent.change(screen.getByLabelText("profile.firstName"), {
    target: { value: "Updated" },
  });
  fireEvent.change(screen.getByLabelText("profile.avatar.choose"), {
    target: {
      files: [new File(["image"], "fixture.png", { type: "image/png" })],
    },
  });
  fireEvent.click(screen.getByRole("button", { name: "profile.save" }));
  await waitFor(() =>
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      firstName: "Updated",
      lastName: null,
    }),
  );
  await screen.findByText("profile.saved");
  expect(
    screen.getByRole("img", { name: "profile.avatar.preview" }),
  ).toBeTruthy();
  expect(mocks.upload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link", { name: "Sessions" }));
  await screen.findByRole("alertdialog");
  fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
  expect(
    screen.getByRole("img", { name: "profile.avatar.preview" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Sessions" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "common.unsaved.discard" }),
  );
  expect(
    await screen.findByRole("heading", { name: "Session list" }),
  ).toBeTruthy();
});
