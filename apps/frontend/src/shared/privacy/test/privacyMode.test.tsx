// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  usePrivacyMode,
  PRIVACY_STORAGE_KEY,
} from "../model/privacyMode.store";
import { PrivateField, PrivateValue } from "../ui/PrivateValue";
import { PrivacyModeToggle } from "@/widgets/navbar/ui/PrivacyModeToggle";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/ui/toast", () => ({
  toast: {
    loading: vi.fn(() => "mutation-toast"),
    error: vi.fn(),
    info: vi.fn(),
  },
}));
beforeEach(() => {
  localStorage.clear();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  vi.clearAllMocks();
});
it("masks addresses without leaving the real value in text, title, labels or fields", () => {
  const { container } = render(
    <>
      <PrivacyModeToggle />
      <PrivateValue value="private.example.net:25570" />
      <PrivateField>
        <input aria-label="Connection" value="private.example.net" readOnly />
      </PrivateField>
    </>,
  );
  expect(screen.getByText("private.example.net:25570")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Privacy.toggle" }),
  );
  expect(container.innerHTML).not.toContain("private.example.net");
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.mouseOver(
    screen.getAllByLabelText("Navbar.Privacy.hiddenAddress")[0],
  );
  expect(container.textContent).not.toContain("private.example.net");
  expect(JSON.parse(localStorage.getItem(PRIVACY_STORAGE_KEY)!)).toMatchObject({
    enabled: true,
  });
});
it("keeps email masking optional and restores the setting on rehydration", () => {
  render(
    <>
      <PrivacyModeToggle />
      <PrivateValue kind="email" value="private@example.net" />
    </>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Privacy.toggle" }),
  );
  expect(screen.getByText("private@example.net")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Privacy.options" }),
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Navbar.Privacy.hideEmails" }),
  );
  expect(screen.queryByText("private@example.net")).toBeNull();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  act(() => usePrivacyMode.getState().restore());
  expect(usePrivacyMode.getState()).toMatchObject({
    enabled: true,
    hideEmails: true,
  });
  expect(screen.queryByText("private@example.net")).toBeNull();
});
it("masks secrets independently of the optional email setting and restores values on toggle", () => {
  const { container } = render(
    <>
      <PrivateValue kind="secret" value="fixture-secret-token" />
      <PrivateField kind="secret">
        <a href="otpauth://fixture-secret-uri">Setup</a>
      </PrivateField>
      <PrivateValue kind="email" value="visible@example.test" />
    </>,
  );
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(container.innerHTML).not.toContain("fixture-secret");
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getAllByLabelText("Navbar.Privacy.hiddenSecret")).toHaveLength(
    2,
  );
  expect(screen.getByText("visible@example.test")).toBeTruthy();
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(screen.getByText("fixture-secret-token")).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "otpauth://fixture-secret-uri",
  );
});
it("handles Ctrl/Meta+Shift+H once and ignores typing, repeated keys and composition", () => {
  render(
    <>
      <PrivacyModeToggle />
      <input aria-label="Typing" />
    </>,
  );
  fireEvent.keyDown(document, { key: "H", ctrlKey: true, shiftKey: true });
  expect(usePrivacyMode.getState().enabled).toBe(true);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Typing" }), {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
  });
  fireEvent.keyDown(document, {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
    repeat: true,
  });
  fireEvent.keyDown(document, {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
    isComposing: true,
  });
  expect(usePrivacyMode.getState().enabled).toBe(true);
  fireEvent.keyDown(document, { key: "H", metaKey: true, shiftKey: true });
  expect(usePrivacyMode.getState().enabled).toBe(false);
});
it("synchronizes stored preferences from another tab without exposing the previous address", () => {
  const { container } = render(
    <>
      <PrivacyModeToggle />
      <PrivateValue value="private.example.net" />
    </>,
  );
  localStorage.setItem(
    PRIVACY_STORAGE_KEY,
    JSON.stringify({ enabled: true, hideEmails: true }),
  );
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", { key: PRIVACY_STORAGE_KEY }),
    ),
  );
  expect(usePrivacyMode.getState()).toMatchObject({
    enabled: true,
    hideEmails: true,
  });
  expect(container.textContent).not.toContain("private.example.net");
});
it("dismisses privacy options with Escape and restores focus", () => {
  render(<PrivacyModeToggle />);
  const trigger = screen.getByRole("button", {
    name: "Navbar.Privacy.options",
  });
  fireEvent.click(trigger);
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
it("supports the shortcut, ignores typing and repeated key presses, and cleans up its listener", () => {
  const view = render(
    <>
      <PrivacyModeToggle />
      <input aria-label="Draft" />
      <div contentEditable role="textbox" aria-label="Editor" />
    </>,
  );
  fireEvent.keyDown(document, { key: "H", ctrlKey: true, shiftKey: true });
  expect(usePrivacyMode.getState().enabled).toBe(true);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Draft" }), {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
  });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Editor" }), {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
  });
  fireEvent.keyDown(document, {
    key: "H",
    ctrlKey: true,
    shiftKey: true,
    repeat: true,
  });
  expect(usePrivacyMode.getState().enabled).toBe(true);
  fireEvent.keyDown(document, { key: "h", metaKey: true, shiftKey: true });
  expect(usePrivacyMode.getState().enabled).toBe(false);
  view.unmount();
  fireEvent.keyDown(document, { key: "H", ctrlKey: true, shiftKey: true });
  expect(usePrivacyMode.getState().enabled).toBe(false);
});
it("updates the current tab even when local storage is blocked", () => {
  const blocked = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  try {
    expect(usePrivacyMode.getState().toggle()).toBe(true);
    expect(usePrivacyMode.getState().enabled).toBe(true);
  } finally {
    blocked.mockRestore();
  }
});
