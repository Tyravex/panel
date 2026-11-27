// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NodeTokenDialog } from "../NodeTokenDialog";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const writeText = vi.fn().mockResolvedValue(undefined);
beforeEach(() => {
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  writeText.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("hides the node token and panel URL but keeps explicit copying available", async () => {
  const { container } = render(
    <NodeTokenDialog
      credentials={{ id: "node-1", name: "Node", token: "fixture-node-token" }}
      onClose={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText("adminNodes.agentPanelUrlLabel"), {
    target: { value: "https://private.example.test" },
  });
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(container.innerHTML).not.toContain("fixture-node-token");
  expect(container.innerHTML).not.toContain("private.example.test");
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "adminNodes.copy" }));
  await waitFor(() =>
    expect(writeText).toHaveBeenLastCalledWith("fixture-node-token"),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminNodes.agentConfigCopy" }),
  );
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
  expect(writeText.mock.calls[1][0]).toContain("fixture-node-token");
  expect(writeText.mock.calls[1][0]).toContain("https://private.example.test");
  expect(container.textContent).not.toContain("fixture-node-token");
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(
    screen.getByLabelText<HTMLInputElement>("adminNodes.tokenLabel").value,
  ).toBe("fixture-node-token");
  expect(
    screen.getByLabelText<HTMLInputElement>("adminNodes.agentPanelUrlLabel")
      .value,
  ).toBe("https://private.example.test");
});
