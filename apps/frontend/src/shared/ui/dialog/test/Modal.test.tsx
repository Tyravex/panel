// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Modal } from "../Modal";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("renders a portal, traps keyboard focus and restores it after closing", () => {
  const trigger = document.createElement("button");
  document.body.append(trigger);
  trigger.focus();
  const close = vi.fn();
  const view = render(
    <Modal open title="Update" onClose={close}>
      <button>Last action</button>
    </Modal>,
  );
  expect(screen.getByRole("dialog").parentElement).toBe(
    document.body.lastElementChild,
  );
  const last = screen.getByRole("button", { name: "Last action" });
  last.focus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "common.close" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(document.activeElement).toBe(trigger);
  trigger.remove();
});
it("prevents dismissal while an operation is active", () => {
  const close = vi.fn();
  render(
    <Modal open busy title="Updating" onClose={close}>
      Working
    </Modal>,
  );
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);
  expect(close).not.toHaveBeenCalled();
  expect(
    screen
      .getByRole("button", { name: "common.close" })
      .hasAttribute("disabled"),
  ).toBe(true);
});

it("keeps footer actions outside the scrolling content and includes them in keyboard navigation", () => {
  render(
    <Modal open title="Review" onClose={vi.fn()} footer={<button>Save</button>}>
      <p>Long comparison</p>
    </Modal>,
  );
  const save = screen.getByRole("button", { name: "Save" });
  const body = screen.getByText("Long comparison").parentElement!;
  expect(body.contains(save)).toBe(false);
  expect(save.closest("footer")?.parentElement).toBe(
    screen.getByRole("dialog"),
  );
  save.focus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "common.close" }),
  );
});
