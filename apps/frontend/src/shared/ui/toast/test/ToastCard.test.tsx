// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { toast as transport } from "sonner";
import { ToastCard } from "../ToastCard";

vi.mock("sonner", () => ({ toast: { dismiss: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
const card = (
  kind: "info" | "success" | "loading" = "info",
  duration = 4000,
) => (
  <ToastCard
    id="notice"
    kind={kind}
    message="Saved"
    options={{}}
    duration={duration}
  />
);

it("keeps the remaining duration while hovered instead of closing during reading", () => {
  render(card());
  act(() => vi.advanceTimersByTime(2000));
  fireEvent.mouseEnter(screen.getByRole("status"));
  act(() => vi.advanceTimersByTime(10000));
  expect(transport.dismiss).not.toHaveBeenCalled();
  fireEvent.mouseLeave(screen.getByRole("status"));
  act(() => vi.advanceTimersByTime(1999));
  expect(transport.dismiss).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(transport.dismiss).toHaveBeenCalledWith("notice");
});
it("pauses for keyboard focus and a hidden page, including overlapping pause reasons", () => {
  render(card());
  const close = screen.getByRole("button", { name: "common.close" });
  act(() => vi.advanceTimersByTime(1000));
  fireEvent.focus(close);
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  fireEvent.blur(close, { relatedTarget: document.body });
  act(() => vi.advanceTimersByTime(10000));
  expect(transport.dismiss).not.toHaveBeenCalled();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  act(() => vi.advanceTimersByTime(3000));
  expect(transport.dismiss).toHaveBeenCalledWith("notice");
});
it("does not expire loading and starts a fresh success duration on the same card", () => {
  const view = render(card("loading", Infinity));
  act(() => vi.advanceTimersByTime(60000));
  expect(transport.dismiss).not.toHaveBeenCalled();
  view.rerender(card("success"));
  act(() => vi.advanceTimersByTime(4000));
  expect(transport.dismiss).toHaveBeenCalledWith("notice");
});
it("exposes a dismiss button and action without focusing or executing them automatically", () => {
  const action = vi.fn();
  render(
    <ToastCard
      id="error"
      kind="error"
      message="Copy failed"
      options={{
        context: { id: "abcdefgh-more", name: "Minecraft Test" },
        action: { label: "Retry", onClick: action },
      }}
      duration={8000}
    />,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "Minecraft Test — abcdefgh",
  );
  expect(action).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(document.body);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(action).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "common.close" }));
  expect(transport.dismiss).toHaveBeenCalledWith("error");
});
it("clears its timer on unmount", () => {
  const view = render(card());
  view.unmount();
  act(() => vi.advanceTimersByTime(8000));
  expect(transport.dismiss).not.toHaveBeenCalled();
});
