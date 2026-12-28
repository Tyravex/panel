// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import {
  defaultWorkspacePreferences,
  parseWorkspacePreferences,
  useWorkspacePreferences,
} from "../useWorkspacePreferences";

afterEach(() => {
  cleanup();
  localStorage.clear();
  useAuthStore.setState({ user: null });
  vi.restoreAllMocks();
});

it("validates stored preferences and discards unsupported values", () => {
  expect(parseWorkspacePreferences("{broken")).toEqual(
    defaultWorkspacePreferences,
  );
  expect(parseWorkspacePreferences("null")).toEqual(
    defaultWorkspacePreferences,
  );
  expect(
    parseWorkspacePreferences(
      '{"navigation":"bad","advanced":"yes","fontSize":500}',
    ),
  ).toEqual(defaultWorkspacePreferences);
});

it("isolates preferences between accounts and synchronizes mounted workspaces", () => {
  useAuthStore.setState({ user: { id: 7 } as User });
  const first = renderHook(useWorkspacePreferences);
  const second = renderHook(useWorkspacePreferences);
  act(() => first.result.current.update({ navigation: "top", compact: true }));
  expect(second.result.current.preferences.navigation).toBe("top");
  act(() => useAuthStore.setState({ user: { id: 8 } as User }));
  expect(first.result.current.preferences).toEqual(defaultWorkspacePreferences);
  act(() => useAuthStore.setState({ user: { id: 7 } as User }));
  expect(first.result.current.preferences.navigation).toBe("top");
  act(() => first.result.current.reset());
  expect(second.result.current.preferences).toEqual(
    defaultWorkspacePreferences,
  );
});

it("keeps controls usable when browser storage is unavailable", () => {
  useAuthStore.setState({ user: { id: 999 } as User });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage disabled");
  });
  const hook = renderHook(useWorkspacePreferences);
  act(() => hook.result.current.update({ navigation: "top" }));
  expect(hook.result.current.preferences.navigation).toBe("top");
});
