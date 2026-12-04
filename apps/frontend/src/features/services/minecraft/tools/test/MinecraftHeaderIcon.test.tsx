// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MinecraftHeaderIcon } from "../presentation/MinecraftHeaderIcon";
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../hooks/useMinecraftTools", () => ({ useMinecraftRead: mocks.read }));
const icon = "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHe";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockReturnValue({
    data: { contentBase64: icon, revision: "one" },
  });
});
afterEach(cleanup);
it("uses the actual server icon even while the server is stopped", () => {
  render(
    <MinecraftHeaderIcon id="service" fallback={<span>Inherited icon</span>} />,
  );
  expect(screen.queryByText("Inherited icon")).toBeNull();
  expect(mocks.read).toHaveBeenCalledWith("service", "icon");
  expect(
    screen
      .getByTitle("services.minecraftTools.currentIcon")
      .getAttribute("src"),
  ).toBe(`data:image/png;base64,${icon}`);
});
it("restores inherited artwork after removal or an invalid image", () => {
  const view = render(<MinecraftHeaderIcon id="service" />);
  fireEvent.error(screen.getByTitle("services.minecraftTools.currentIcon"));
  expect(screen.queryByRole("img")).toBeNull();
  mocks.read.mockReturnValue({
    data: { contentBase64: `${icon}AA`, revision: "two" },
  });
  view.rerender(<MinecraftHeaderIcon id="service" />);
  expect(screen.getByTitle("services.minecraftTools.currentIcon")).toBeTruthy();
  mocks.read.mockReturnValue({
    data: { contentBase64: "", revision: "empty" },
  });
  view.rerender(<MinecraftHeaderIcon id="service" />);
  expect(screen.queryByTitle("services.minecraftTools.currentIcon")).toBeNull();
});
it("keeps a previously loaded icon during a temporary read failure and rejects non-PNG data", () => {
  mocks.read.mockReturnValue({ isError: true, data: { contentBase64: icon } });
  const view = render(<MinecraftHeaderIcon id="service" />);
  expect(screen.getByTitle("services.minecraftTools.currentIcon")).toBeTruthy();
  mocks.read.mockReturnValue({ data: { contentBase64: "PHN2ZyBvbmxvYWQ9" } });
  view.rerender(<MinecraftHeaderIcon id="service" />);
  expect(screen.queryByTitle("services.minecraftTools.currentIcon")).toBeNull();
});
