// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useAuth } from "../useAuth";
import { loginApi, mfaVerifyApi, meApi } from "../../api/auth.api";
vi.mock("../../api/auth.api", () => ({
  loginApi: vi.fn(),
  mfaVerifyApi: vi.fn(),
  meApi: vi.fn(),
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: vi.fn() }) },
}));
afterEach(() => {
  useAuthStore.getState().logout();
  vi.resetAllMocks();
});
it("does not fetch a user or mark login complete before MFA succeeds", async () => {
  const challenge = { mfaRequired: true as const, challengeToken: "challenge" };
  vi.mocked(loginApi).mockResolvedValue({ data: challenge } as never);
  const auth = useAuth();
  expect(
    await auth.login({ usernameOrEmail: "test", password: "secret" }),
  ).toEqual(challenge);
  expect(meApi).not.toHaveBeenCalled();
  expect(useAuthStore.getState().user).toBeNull();
  vi.mocked(mfaVerifyApi).mockResolvedValue({
    data: { success: true },
  } as never);
  vi.mocked(meApi).mockResolvedValue({
    data: { id: 7, username: "test" },
  } as never);
  expect(await auth.completeMfa("challenge", "123456")).toBe(true);
  expect(mfaVerifyApi).toHaveBeenCalledWith({
    challengeToken: "challenge",
    code: "123456",
  });
  expect(useAuthStore.getState().user?.id).toBe(7);
});
it("does not revive a session invalidated while MFA was being verified", async () => {
  vi.mocked(mfaVerifyApi).mockImplementation(async () => {
    useAuthStore.getState().logout();
    return { data: {} } as never;
  });
  vi.mocked(meApi).mockResolvedValue({ data: { id: 7 } } as never);
  expect(await useAuth().completeMfa("challenge", "123456")).toBe(false);
  expect(useAuthStore.getState().user).toBeNull();
});
