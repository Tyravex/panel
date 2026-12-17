// @vitest-environment jsdom
import type { ReactElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { toast as transport } from "sonner";
import { toast } from "../notify";
import { toastDurations, toastIdentity } from "../model";

vi.mock("sonner", () => ({
  toast: { custom: vi.fn((_render, options) => options.id), dismiss: vi.fn() },
}));
afterEach(() => vi.clearAllMocks());
it("uses status-specific durations and lets the card run the only auto-close timer", () => {
  for (const kind of [
    "success",
    "info",
    "warning",
    "error",
    "loading",
  ] as const) {
    toast[kind]("Message");
    const calls = vi.mocked(transport.custom).mock.calls;
    const [render, options] = calls[calls.length - 1];
    const element = render("unused") as ReactElement<{ duration: number }>;
    expect(element.props.duration).toBe(toastDurations[kind]);
    expect(options?.duration).toBe(Infinity);
  }
});
it("collapses identical notifications but keeps independent services separate", () => {
  const first = toast.success("Saved", { context: { id: "service-one" } });
  expect(toast.success("Saved", { context: { id: "service-one" } })).toBe(
    first,
  );
  expect(toast.success("Saved", { context: { id: "service-two" } })).not.toBe(
    first,
  );
  expect(toastIdentity("info", "secret value", {})).not.toContain("secret");
});
it("updates loading and its outcome using the caller's single operation identifier", () => {
  const id = toast.loading("Saving", { id: "save-role" });
  expect(toast.success("Saved", { id })).toBe(id);
  expect(
    vi.mocked(transport.custom).mock.calls.map((call) => call[1]?.id),
  ).toEqual(["save-role", "save-role"]);
});
