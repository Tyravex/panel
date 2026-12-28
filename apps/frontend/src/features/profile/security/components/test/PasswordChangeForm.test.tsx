// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { PasswordChangeForm } from "../PasswordChangeForm";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  logout: vi.fn(),
  setUser: vi.fn(),
  markSaved: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({ api: { patch: mocks.patch } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: {
    getState: () => ({
      sessionVersion: 0,
      user: { id: 42 },
      logout: mocks.logout,
    }),
  },
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: mocks.setUser }) },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: mocks.markSaved }),
}));
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
});
function Location() {
  const location = useLocation();
  return (
    <output>
      {location.pathname}
      {location.state?.passwordChanged ? " password changed" : ""}
    </output>
  );
}
function mount() {
  render(
    <MemoryRouter initialEntries={["/profile?tab=security"]}>
      <QueryClientProvider client={new QueryClient()}>
        <PasswordChangeForm />
        <Location />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
function fill(confirmation: string) {
  fireEvent.change(screen.getByLabelText("profile.password.currentPassword"), {
    target: { value: "Current-Password-123" },
  });
  fireEvent.change(screen.getByLabelText("profile.password.newPassword"), {
    target: { value: "New-Password-456" },
  });
  fireEvent.change(screen.getByLabelText("profile.password.confirmation"), {
    target: { value: confirmation },
  });
}
it("blocks mismatched confirmation without sending passwords", () => {
  mount();
  fill("different-password");
  fireEvent.submit(
    screen
      .getByRole("button", { name: "profile.password.submit" })
      .closest("form")!,
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "profile.password.errors.mismatch",
  );
  expect(mocks.patch).not.toHaveBeenCalled();
});
it("forces revealed passwords to stay masked in privacy mode without clearing the draft", () => {
  mount();
  fill("New-Password-456");
  const current = screen.getByLabelText<HTMLInputElement>(
    "profile.password.currentPassword",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.password.show" }),
  );
  expect(current.type).toBe("text");
  act(() => usePrivacyMode.getState().setEnabled(true));
  for (const key of ["currentPassword", "newPassword", "confirmation"]) {
    expect(
      screen.getByLabelText<HTMLInputElement>(`profile.password.${key}`).type,
    ).toBe("password");
  }
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: "profile.password.show",
    }).disabled,
  ).toBe(true);
  expect(current.value).toBe("Current-Password-123");
  expect(mocks.patch).not.toHaveBeenCalled();
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(current.value).toBe("Current-Password-123");
});
it("clears local authentication and redirects with a success message after password change", async () => {
  mocks.patch.mockResolvedValue({ data: { success: true } });
  mount();
  fill("New-Password-456");
  fireEvent.submit(
    screen
      .getByRole("button", { name: "profile.password.submit" })
      .closest("form")!,
  );
  await waitFor(() =>
    expect(screen.getByText("/login password changed")).toBeTruthy(),
  );
  expect(mocks.patch).toHaveBeenCalledWith("/user/security/password", {
    currentPassword: "Current-Password-123",
    newPassword: "New-Password-456",
  });
  expect(mocks.logout).toHaveBeenCalledOnce();
  expect(mocks.setUser).toHaveBeenCalledWith(null);
  expect(mocks.markSaved).toHaveBeenCalled();
});
