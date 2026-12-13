// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DialogFrame } from "../DialogFrame";

afterEach(cleanup);

it("dismisses only the top dialog and keeps scrolling locked until the last closes", () => {
  document.body.style.overflow = "auto";
  const outerClose = vi.fn(),
    innerClose = vi.fn();
  const outer = render(
    <DialogFrame open label="Outer" onClose={outerClose}>
      <button>Outer action</button>
    </DialogFrame>,
  );
  const inner = render(
    <DialogFrame open label="Inner" onClose={innerClose}>
      <button>Inner action</button>
    </DialogFrame>,
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(innerClose).toHaveBeenCalledTimes(1);
  expect(outerClose).not.toHaveBeenCalled();
  inner.unmount();
  expect(document.body.style.overflow).toBe("hidden");
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Outer action" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(outerClose).toHaveBeenCalledTimes(1);
  outer.unmount();
  expect(document.body.style.overflow).toBe("auto");
});

it("does not unlock the body when the underlying dialog unmounts first", () => {
  document.body.style.overflow = "scroll";
  const outer = render(
    <DialogFrame open label="Outer" onClose={vi.fn()}>
      Outer
    </DialogFrame>,
  );
  const inner = render(
    <DialogFrame open label="Inner" onClose={vi.fn()}>
      Inner
    </DialogFrame>,
  );
  outer.unmount();
  expect(document.body.style.overflow).toBe("hidden");
  inner.unmount();
  expect(document.body.style.overflow).toBe("scroll");
});

it("keeps a child dialog above its parent when both mount in the same commit", () => {
  const outerClose = vi.fn(),
    innerClose = vi.fn();
  const view = (child: boolean) => (
    <DialogFrame open label="Outer" onClose={outerClose}>
      <button>Outer action</button>
      <DialogFrame open={child} label="Inner" onClose={innerClose}>
        <button>Inner action</button>
      </DialogFrame>
    </DialogFrame>
  );
  const rendered = render(view(true));
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Inner action" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(innerClose).toHaveBeenCalledTimes(1);
  expect(outerClose).not.toHaveBeenCalled();
  rendered.rerender(view(false));
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Outer action" }),
  );
});

it("keeps an active operation open on both Escape and backdrop clicks", () => {
  const close = vi.fn();
  render(
    <DialogFrame open busy label="Working" onClose={close}>
      Busy
    </DialogFrame>,
  );
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
  expect(close).not.toHaveBeenCalled();
});
