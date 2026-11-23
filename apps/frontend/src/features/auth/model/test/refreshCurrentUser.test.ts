import { afterEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/app/store/auth.store";
import { meApi } from "../../api/auth.api";
import { refreshCurrentUser } from "../refreshCurrentUser";

const sync = vi.hoisted(() => vi.fn());
vi.mock("../../api/auth.api", () => ({ meApi: vi.fn() }));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: sync }) },
}));
const user = (id: number, permissions: string[] = []) =>
  ({ id, permissions, roles: ["Support"] }) as any;
afterEach(() => {
  useAuthStore.getState().logout();
  vi.clearAllMocks();
});

it("updates an open account with newly granted permissions and shares simultaneous refreshes", async () => {
  useAuthStore.getState().setUser(user(2));
  let finish!: (value: any) => void;
  vi.mocked(meApi).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const first = refreshCurrentUser();
  const second = refreshCurrentUser();
  finish({ data: user(2, ["support:read", "support:manage"]) });
  await Promise.all([first, second]);
  expect(meApi).toHaveBeenCalledTimes(1);
  expect(useAuthStore.getState().user?.permissions).toContain("support:manage");
  expect(sync).toHaveBeenCalledTimes(1);
});

it("cannot restore an account after logout or replace another signed-in account", async () => {
  useAuthStore.getState().setUser(user(2));
  let finish!: (value: any) => void;
  vi.mocked(meApi).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const request = refreshCurrentUser();
  useAuthStore.getState().logout();
  useAuthStore.getState().setUser(user(3));
  finish({ data: user(2, ["support:manage"]) });
  await request;
  expect(useAuthStore.getState().user?.id).toBe(3);
  expect(sync).not.toHaveBeenCalled();
});
