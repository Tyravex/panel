// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useSidebarPreference } from "../hooks/useSidebarPreference";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });
it("persists the layout across mounts and isolates different accounts", () => {
  const hook = renderHook(({ id }) => useSidebarPreference(id), { initialProps: { id: 42 } });
  expect(hook.result.current.collapsed).toBe(false);
  act(() => hook.result.current.setCollapsed(true));
  expect(hook.result.current.collapsed).toBe(true);
  hook.rerender({ id: 43 });
  expect(hook.result.current.collapsed).toBe(false);
  hook.rerender({ id: 42 });
  expect(hook.result.current.collapsed).toBe(true);
  hook.unmount();
  expect(renderHook(() => useSidebarPreference(42)).result.current.collapsed).toBe(true);
});
it("updates another tab through storage events", () => {
  const hook = renderHook(() => useSidebarPreference(62));
  act(() => {
    localStorage.setItem("tyravex.sidebar.collapsed:62", "1");
    window.dispatchEvent(new StorageEvent("storage", { key: "tyravex.sidebar.collapsed:62" }));
  });
  expect(hook.result.current.collapsed).toBe(true);
});
it("keeps toggling usable when storage is blocked and ignores anonymous writes", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Blocked"); });
  const hook = renderHook(() => useSidebarPreference(72));
  act(() => hook.result.current.setCollapsed(true));
  expect(hook.result.current.collapsed).toBe(true);
  act(() => hook.result.current.setCollapsed(false));
  expect(hook.result.current.collapsed).toBe(false);
  const anonymous = renderHook(() => useSidebarPreference());
  act(() => anonymous.result.current.setCollapsed(true));
  expect(anonymous.result.current.collapsed).toBe(false);
});
it("keeps toggling usable when storage is readable but its write quota is exhausted", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
  const hook = renderHook(() => useSidebarPreference(73));
  act(() => hook.result.current.setCollapsed(true));
  expect(hook.result.current.collapsed).toBe(true);
  act(() => hook.result.current.setCollapsed(false));
  expect(hook.result.current.collapsed).toBe(false);
});
