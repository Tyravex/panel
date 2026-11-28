// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useRuntimeFreshness } from "../useRuntimeFreshness";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("expires an old resource reading and accepts a newer one", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
  const initial = Date.now();
  const hook = renderHook(({ stamp }) => useRuntimeFreshness(stamp), {
    initialProps: { stamp: initial },
  });
  expect(hook.result.current).toBe(true);
  act(() => vi.advanceTimersByTime(30000));
  expect(hook.result.current).toBe(false);
  hook.rerender({ stamp: Date.now() });
  expect(hook.result.current).toBe(true);
});
it("does not show already expired cached readings as fresh on mount", () => {
  const hook = renderHook(() => useRuntimeFreshness(Date.now() - 31000));
  expect(hook.result.current).toBe(false);
});
it("expires a sampled resource at its own timestamp rather than the HTTP response time", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
  const stamp = Date.now() - 10000;
  const hook = renderHook(() => useRuntimeFreshness(stamp, 15000));
  expect(hook.result.current).toBe(true);
  act(() => vi.advanceTimersByTime(5000));
  expect(hook.result.current).toBe(false);
});
