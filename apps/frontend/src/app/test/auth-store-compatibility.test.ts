import { beforeEach, expect, it } from "vitest";
import { useAuthStore as legacy } from "../store/auth.store";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { SessionUser } from "@/shared/session/model/types";

beforeEach(() =>
  useAuthStore.setState({
    user: null,
    isLoading: true,
    sessionVersion: 0,
    sessionExpired: false,
  }),
);

it("keeps reviewed plugin imports on the same authoritative session store", () => {
  expect(legacy).toBe(useAuthStore);
  const user = {
    id: 7,
    username: "operator",
    permissions: ["node:read"],
  } as SessionUser;
  legacy.getState().setUser(user);
  expect(useAuthStore.getState().user).toBe(user);
  useAuthStore.getState().expireSession();
  expect(legacy.getState()).toMatchObject({
    user: null,
    sessionExpired: true,
    sessionVersion: 1,
  });
  legacy.getState().logout();
  expect(useAuthStore.getState()).toMatchObject({
    user: null,
    sessionExpired: false,
    sessionVersion: 2,
  });
});
