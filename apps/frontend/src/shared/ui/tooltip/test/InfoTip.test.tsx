// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfoTip } from "../InfoTip";
afterEach(cleanup);
describe("InfoTip", () => {
  it("keeps the tooltip inside a narrow viewport", () => {
    render(<InfoTip label="Viewport information">Guidance</InfoTip>);
    const button = screen.getByRole("button", { name: "Viewport information" });
    const rect = vi
      .spyOn(button.parentElement!, "getBoundingClientRect")
      .mockReturnValue({ left: window.innerWidth - 5, bottom: 40 } as DOMRect);
    fireEvent.click(button);
    const tooltip = screen.getByRole("tooltip") as HTMLElement;
    expect(
      parseFloat(tooltip.style.left) + parseFloat(tooltip.style.width),
    ).toBeLessThanOrEqual(window.innerWidth - 12);
    rect.mockRestore();
  });
  it("stays visible after a focus followed by a click, and supports Escape and outside taps", () => {
    render(<InfoTip label="More information">Guidance</InfoTip>);
    const button = screen.getByRole("button", { name: "More information" });
    fireEvent.focus(button);
    fireEvent.click(button);
    expect(screen.getByRole("tooltip").textContent).toBe("Guidance");
    expect(button.getAttribute("aria-describedby")).toBe(
      screen.getByRole("tooltip").id,
    );
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
