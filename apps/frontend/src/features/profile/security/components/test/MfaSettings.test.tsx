// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MfaSettings } from "../MfaSettings";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";

const mocks = vi.hoisted(() => ({
  mfa: vi.fn(),
  setup: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../api/account-security.api", () => ({
  accountSecurityApi: mocks,
}));
vi.mock("@/shared/api/client", () => ({ api: { post: vi.fn() } }));
beforeEach(() => {
  vi.clearAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  mocks.mfa.mockResolvedValue({
    enabled: false,
    enrollmentEnabled: true,
    keyReady: true,
  });
  mocks.setup.mockResolvedValue({
    secret: "FIXTURE-MFA-SECRET",
    uri: "otpauth://totp/fixture?secret=FIXTURE-MFA-SECRET",
  });
  mocks.confirm.mockResolvedValue({
    recoveryCodes: ["fixture-recovery-1", "fixture-recovery-2"],
  });
});
afterEach(cleanup);

it("hides the setup secret, authenticator link and recovery codes, preserving them when toggled", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const { container, unmount } = render(
    <QueryClientProvider client={client}>
      <MfaSettings sessionKey="fixture-session" />
    </QueryClientProvider>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "profile.workspace.manageMfa" }),
  );
  const password = await screen.findByLabelText("profile.security.password");
  fireEvent.change(password, { target: { value: "fixture-password" } });
  fireEvent.click(
    screen.getByRole("button", { name: "profile.security.setup" }),
  );
  await screen.findByText("FIXTURE-MFA-SECRET");
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(container.innerHTML).not.toContain("FIXTURE-MFA-SECRET");
  expect(screen.queryByRole("link")).toBeNull();
  const code = screen.getByLabelText<HTMLInputElement>("auth.security.code");
  expect(code.type).toBe("password");
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(screen.getByRole("link").getAttribute("href")).toContain(
    "FIXTURE-MFA-SECRET",
  );
  fireEvent.change(code, { target: { value: "123456" } });
  fireEvent.click(
    screen.getByRole("button", { name: "profile.security.confirm" }),
  );
  await screen.findByText("fixture-recovery-1");
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(container.innerHTML).not.toContain("fixture-recovery-");
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(screen.getByText("fixture-recovery-2")).toBeTruthy();
  expect(mocks.setup).toHaveBeenCalledOnce();
  expect(mocks.confirm).toHaveBeenCalledOnce();
  unmount();
  client.clear();
});
