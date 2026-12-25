// @vitest-environment jsdom
import { StrictMode, type PropsWithChildren } from "react";
import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useObjectUrl } from "../useObjectUrl";

afterEach(() => vi.unstubAllGlobals());

it("keeps one live preview and releases superseded and unmounted resources", () => {
  let sequence = 0;
  const live = new Set<string>();
  const create = vi.fn(() => {
    const url = `blob:${++sequence}`;
    live.add(url);
    return url;
  });
  const revoke = vi.fn((url: string) => live.delete(url));
  vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
  const first = new Blob(["first"]),
    second = new Blob(["second"]);
  const hook = renderHook(
    ({ file }: { file: Blob | null }) => useObjectUrl(file),
    {
      initialProps: { file: first as Blob | null },
      wrapper: ({ children }: PropsWithChildren) => (
        <StrictMode>{children}</StrictMode>
      ),
    },
  );
  expect(live).toEqual(new Set([hook.result.current]));
  hook.rerender({ file: second });
  expect(live).toEqual(new Set([hook.result.current]));
  hook.rerender({ file: null });
  expect(hook.result.current).toBeNull();
  expect(live.size).toBe(0);
  hook.rerender({ file: first });
  hook.unmount();
  expect(live.size).toBe(0);
  expect(revoke).toHaveBeenCalledTimes(create.mock.calls.length);
});
