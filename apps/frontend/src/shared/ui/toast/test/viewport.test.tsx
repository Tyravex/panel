// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  toastPlacement,
  useToastObstacle,
  useToastPlacement,
} from "../viewport";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("keeps the navbar free and limits the visible stack on a small screen above transfers", () => {
  const view = { width: 390, height: 640, navbar: 64 };
  const result = toastPlacement(view, [
    { left: 16, right: 374, top: 350, bottom: 624 },
  ]);
  expect(result.bottom).toBe(302);
  expect(result.visible).toBe(1);
  expect(view.height - result.bottom - result.maxHeight).toBeGreaterThan(
    view.navbar,
  );
});
it("ignores unrelated overlays and permits at most three visible messages", () => {
  expect(
    toastPlacement({ width: 1440, height: 900, navbar: 52 }, [
      { left: 0, right: 300, top: 300, bottom: 850 },
    ]),
  ).toEqual({ bottom: 16, visible: 3, maxHeight: 180 });
});
it("removes a closed or unmounted transfer obstacle instead of retaining a stale bottom offset", () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 700,
    right: 1024,
    top: 450,
    bottom: 750,
  } as DOMRect);
  function Widget({ open }: { open: boolean }) {
    const ref = useToastObstacle(open);
    return open ? <aside ref={ref}>transfers</aside> : null;
  }
  function Placement() {
    const value = useToastPlacement();
    return <output>{value.bottom}</output>;
  }
  const view = render(
    <>
      <Widget open />
      <Placement />
    </>,
  );
  expect(Number(screen.getByRole("status").textContent)).toBeGreaterThan(16);
  view.rerender(
    <>
      <Widget open={false} />
      <Placement />
    </>,
  );
  expect(screen.getByRole("status").textContent).toBe("16");
});
