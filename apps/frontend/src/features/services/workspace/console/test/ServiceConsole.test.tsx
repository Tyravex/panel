// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { defaultWorkspacePreferences } from "../../preferences/useWorkspacePreferences";
import { ServiceConsole } from "../ServiceConsole";
import { consolePlainText } from "../consoleText";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

it("discards terminal controls and renders HTML-shaped log content as text", () => {
  expect(consolePlainText("\x1b[31merror\x1b[0m\x00")).toBe("error");
  const { container } = render(
    <ServiceConsole
      preferences={defaultWorkspacePreferences}
      onChange={vi.fn()}
      connected
      lines={[{ id: "1", text: "<img src=x onerror=alert(1)>" }]}
    />,
  );
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
});

it("pauses the view, resumes new output, searches and clears only the local view", () => {
  const first = [{ id: "1", text: "ready" }];
  const next = [...first, { id: "2", text: "new output" }];
  const props = {
    preferences: defaultWorkspacePreferences,
    onChange: vi.fn(),
    connected: true,
  };
  const view = render(<ServiceConsole {...props} lines={first} />);
  fireEvent.click(
    screen.getByRole("button", { name: "services.workspace.console.pause" }),
  );
  view.rerender(<ServiceConsole {...props} lines={next} />);
  expect(screen.queryByText("new output")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "services.workspace.console.resume" }),
  );
  expect(screen.getByText("new output")).toBeTruthy();
  fireEvent.change(
    screen.getByRole("textbox", { name: "services.workspace.console.search" }),
    { target: { value: "new" } },
  );
  expect(screen.queryByText("ready")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "services.workspace.console.clear" }),
  );
  expect(screen.queryByText("new output")).toBeNull();
  expect(next).toHaveLength(2);
});

it("does not offer a shell or show a connected status without a log stream", () => {
  render(
    <ServiceConsole
      preferences={defaultWorkspacePreferences}
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByRole("log").textContent).toContain(
    "services.workspace.console.unavailable",
  );
  expect(screen.queryByRole("button", { name: /send/i })).toBeNull();
});
