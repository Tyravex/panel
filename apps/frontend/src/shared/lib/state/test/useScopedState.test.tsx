// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useScopedState } from "../useScopedState";

describe("Scoped drafts", () => {
  it("compares dependency values and retains setter identity on ordinary renders", () => {
    const api = {};
    const hook = renderHook(
      ({ source }) => useScopedState([source, "id"], () => ({ value: 0 })),
      { initialProps: { source: api } },
    );
    const update = hook.result.current[1];
    act(() => update({ value: 2 }));
    hook.rerender({ source: api });
    expect(hook.result.current[1]).toBe(update);
    expect(hook.result.current[0]).toEqual({ value: 2 });
    hook.rerender({ source: {} });
    expect(hook.result.current[0]).toEqual({ value: 0 });
  });
  it("keeps edits on ordinary renders and resets them when the resource changes", () => {
    const hook = renderHook(({ id, initial }) => useScopedState(id, initial), {
      initialProps: { id: "first", initial: "name" },
    });
    act(() => hook.result.current[1]("edited"));
    hook.rerender({ id: "first", initial: "another default" });
    expect(hook.result.current[0]).toBe("edited");
    hook.rerender({ id: "second", initial: "second name" });
    expect(hook.result.current[0]).toBe("second name");
  });
  it("rejects callbacks from an old resource, including after returning to that resource", () => {
    const hook = renderHook(({ id }) => useScopedState(id, 0), {
      initialProps: { id: "first" },
    });
    const obsolete = hook.result.current[1];
    hook.rerender({ id: "second" });
    act(() => hook.result.current[1](3));
    act(() => obsolete(99));
    expect(hook.result.current[0]).toBe(3);
    hook.rerender({ id: "first" });
    act(() => hook.result.current[1]((value) => value + 1));
    act(() => obsolete(99));
    expect(hook.result.current[0]).toBe(1);
  });
});
