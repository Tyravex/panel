// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { EmailVerification } from "../EmailVerification";
import { EmailChangeForm } from "../EmailChangeForm";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));
const status = {
  verified: false,
  mailReady: false,
  publicUrlReady: true,
  changeAvailable: true,
  pending: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: { id: 42 } as never, sessionVersion: 3 });
  mocks.get.mockImplementation((path: string) =>
    Promise.resolve({
      data: path.endsWith("/mfa") ? { enabled: false } : { ...status },
    }),
  );
  mocks.post.mockResolvedValue({ data: { requested: true } });
});
afterEach(cleanup);
function mount(children: React.ReactNode) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {children}
    </QueryClientProvider>,
  );
}
it("explains unavailable mail and does not offer a verification or email-change request", async () => {
  mount(
    <>
      <EmailVerification sessionKey="42:3" />
      <EmailChangeForm sessionKey="42:3" />
    </>,
  );
  expect(await screen.findByText("profile.account.mailNotReady")).toBeTruthy();
  expect(screen.queryByLabelText("profile.security.password")).toBeNull();
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: "profile.account.changeEmail",
    }).disabled,
  ).toBe(true);
  expect(mocks.post).not.toHaveBeenCalled();
});
it("requires configured public URLs before showing email verification controls", async () => {
  mocks.get.mockResolvedValue({
    data: { ...status, mailReady: true, publicUrlReady: false },
  });
  mount(<EmailVerification sessionKey="42:3" />);
  expect(
    await screen.findByText("profile.account.publicUrlNotReady"),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "profile.security.verifyEmail" }),
  ).toBeNull();
});
it("queues the new address with password proof without replacing the current account", async () => {
  mocks.get.mockImplementation((path: string) =>
    Promise.resolve({
      data: path.endsWith("/mfa")
        ? { enabled: false }
        : { ...status, mailReady: true },
    }),
  );
  mount(<EmailChangeForm sessionKey="42:3" />);
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "profile.account.changeEmail",
      }).disabled,
    ).toBe(false),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.changeEmail" }),
  );
  fireEvent.change(screen.getByLabelText("profile.account.newEmail"), {
    target: { value: "new@example.test" },
  });
  fireEvent.change(screen.getByLabelText("profile.security.password"), {
    target: { value: "current-password" },
  });
  fireEvent.submit(
    screen
      .getByRole("button", { name: "profile.account.sendEmailChange" })
      .closest("form")!,
  );
  expect(
    await screen.findByText("profile.account.emailChangeQueued"),
  ).toBeTruthy();
  expect(mocks.post).toHaveBeenCalledWith("/user/security/email/change", {
    email: "new@example.test",
    confirmationPassword: "current-password",
  });
  expect(useAuthStore.getState().user).toEqual({ id: 42 });
});
it("does not send a verification request after the active account changes", async () => {
  mocks.get.mockResolvedValue({ data: { ...status, mailReady: true } });
  mount(<EmailVerification sessionKey="42:3" />);
  const field = await screen.findByLabelText("profile.security.password");
  fireEvent.change(field, { target: { value: "current-password" } });
  useAuthStore.setState({ sessionVersion: 4 });
  fireEvent.submit(
    screen
      .getByRole("button", { name: "profile.security.verifyEmail" })
      .closest("form")!,
  );
  expect(mocks.post).not.toHaveBeenCalled();
});
