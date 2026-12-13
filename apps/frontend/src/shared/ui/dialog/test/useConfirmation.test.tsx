// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useConfirmation } from "../useConfirmation";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

it("performs an operation only after explicit acceptance and restores trigger focus", async () => {
  const operation = vi.fn();
  function Example() {
    const { confirm, confirmationDialog } = useConfirmation();
    return (
      <>
        {confirmationDialog}
        <button
          onClick={async () => {
            if (await confirm("Remove item?")) operation();
          }}
        >
          Remove
        </button>
      </>
    );
  }
  render(<Example />);
  const trigger = screen.getByRole("button", { name: "Remove" });
  trigger.focus();
  fireEvent.click(trigger);
  expect(operation).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "common.cancel" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => {});
  expect(operation).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "common.confirm",
    }),
  );
  await act(async () => {});
  expect(operation).toHaveBeenCalledTimes(1);
});

it("rejects duplicate requests and cancels the pending operation when its owner unmounts", async () => {
  const view = renderHook(() => useConfirmation());
  let pending!: Promise<boolean>;
  act(() => {
    pending = view.result.current.confirm("First");
  });
  await expect(view.result.current.confirm("Second")).resolves.toBe(false);
  view.unmount();
  await expect(pending).resolves.toBe(false);
});
