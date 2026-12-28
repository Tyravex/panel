import type { User } from "@/entities/User";
// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  useWorkspacePreferences,
  defaultWorkspacePreferences,
} from "../useWorkspacePreferences";
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, patch: mocks.patch },
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
  useAuthStore.setState({ user: null });
  vi.resetAllMocks();
});
it("loads the account layout on a fresh browser", async () => {
  useAuthStore.setState({ user: { id: 701 } as User, sessionVersion: 1 });
  mocks.get.mockResolvedValue({
    data: {
      preferences: { ...defaultWorkspacePreferences, navigation: "top" },
    },
  });
  const hook = renderHook(useWorkspacePreferences);
  await waitFor(() =>
    expect(hook.result.current.preferences.navigation).toBe("top"),
  );
  expect(mocks.patch).not.toHaveBeenCalled();
});
it("does not overwrite a new layout with an older in-flight server response", async () => {
  useAuthStore.setState({ user: { id: 702 } as User, sessionVersion: 1 });
  let resolve!: (value: {
    data: { preferences: typeof defaultWorkspacePreferences };
  }) => void;
  mocks.get.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  mocks.patch.mockResolvedValue({});
  const hook = renderHook(useWorkspacePreferences);
  act(() => hook.result.current.update({ navigation: "top" }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledOnce());
  await act(async () => {
    resolve({ data: { preferences: defaultWorkspacePreferences } });
    await Promise.resolve();
  });
  expect(hook.result.current.preferences.navigation).toBe("top");
});
