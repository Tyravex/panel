// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { LoginMethodSettings } from "../LoginMethodSettings";
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (
    select: (state: { user: { permissions: string[] } }) => unknown,
  ) => select({ user: { permissions: ["security:manage"] } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockResolvedValue({
    data: {
      settings: {
        enabled: false,
        version: 0,
        origin: "https://panel.test",
        rpId: "panel.test",
        ready: true,
      },
      providers: [],
    },
  });
  mocks.patch.mockResolvedValue({ data: { success: true } });
});
afterEach(cleanup);
it("keeps a switch as an unsaved draft until password confirmation and explicit save", async () => {
  render(<LoginMethodSettings />);
  const check = await screen.findByRole("checkbox");
  fireEvent.click(check);
  expect(mocks.patch).not.toHaveBeenCalled();
  expect(
    (screen.getByText("auth.loginMethods.savePasskeys") as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("auth.loginMethods.password"), {
    target: { value: "current-password" },
  });
  fireEvent.click(screen.getByText("auth.loginMethods.savePasskeys"));
  await waitFor(() =>
    expect(mocks.patch).toHaveBeenCalledWith("/admin/authentication-methods", {
      enabled: true,
      version: 0,
      confirmationPassword: "current-password",
      code: "",
    }),
  );
  await waitFor(() =>
    expect(
      (screen.getByLabelText("auth.loginMethods.password") as HTMLInputElement)
        .value,
    ).toBe(""),
  );
});
