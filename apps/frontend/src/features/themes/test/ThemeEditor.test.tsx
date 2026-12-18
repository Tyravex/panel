// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { api } from "@/shared/api/client";
import type { PanelTheme } from "../theme";
import { ThemeEditor } from "../ThemeEditor";

vi.mock("@/shared/api/client", () => ({
  api: { post: vi.fn(), patch: vi.fn() },
}));
vi.mock("@/shared/branding/branding", () => ({
  usePanelBranding: () => ({ panelName: "Tyravex" }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, value?: { count?: number }) =>
      value?.count === undefined ? key : `${key}:${value.count}`,
    i18n: { language: "en" },
  }),
}));
const theme: PanelTheme = {
  id: "custom-one",
  key: "custom.one",
  name: "Custom",
  description: null,
  source: "CUSTOM",
  isEnabled: true,
  userSelectable: true,
  version: 3,
  tokens: {
    background: "#000000",
    surface: "#111111",
    surfaceElevated: "#222222",
    border: "#333333",
    primary: "#0066cc",
    accent: "#66aaff",
    textPrimary: "#ffffff",
    textSecondary: "#bbbbbb",
    success: "#00ff00",
    warning: "#ffcc00",
    danger: "#ff0000",
    radius: 12,
  },
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.patch).mockResolvedValue({ data: {} });
  vi.mocked(api.post).mockResolvedValue({ data: {} });
});
afterEach(cleanup);
function show(canEdit = true, clone = false, source = "CUSTOM") {
  const saved = vi.fn(),
    cancel = vi.fn();
  const result = renderWithUnsavedChanges(
    <ThemeEditor
      theme={{ ...theme, source }}
      clone={clone}
      canEdit={canEdit}
      onSaved={saved}
      onCancel={cancel}
    />,
  );
  return { ...result, saved, cancel };
}
const unloadBlocked = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
it("updates the isolated preview and measured contrast when a color changes", () => {
  show();
  const panel = screen.getByRole("region", {
    name: "appearance.contrast.title",
  });
  const previous = within(panel).getByRole("status").textContent;
  fireEvent.change(screen.getByLabelText("appearance.colors.textPrimary"), {
    target: { value: "#000000" },
  });
  expect(within(panel).getByRole("status").textContent).not.toBe(previous);
  expect(within(panel).getAllByText(/1\.00:1/).length).toBeGreaterThan(0);
  expect(
    screen
      .getByText(/appearance.previewConsole/)
      .closest("[style]")
      ?.getAttribute("style"),
  ).toContain("--color-text-primary: #000000");
  expect(api.patch).not.toHaveBeenCalled();
});
it("clears dirty state and disables saving when name, color and description are reverted", () => {
  show();
  const name = screen.getByLabelText("appearance.name"),
    color = screen.getByLabelText("appearance.colors.primary"),
    description = screen.getByLabelText("appearance.description");
  expect(unloadBlocked()).toBe(false);
  fireEvent.change(name, { target: { value: "Changed" } });
  fireEvent.change(color, { target: { value: "#ffffff" } });
  fireEvent.change(description, { target: { value: "Draft" } });
  expect(unloadBlocked()).toBe(true);
  fireEvent.change(name, { target: { value: "Custom" } });
  fireEvent.change(color, { target: { value: theme.tokens.primary } });
  fireEvent.change(description, { target: { value: "" } });
  expect(unloadBlocked()).toBe(false);
  expect(
    (
      screen.getByRole("button", {
        name: "appearance.save",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
it("keeps contrast available to readers and rejects programmatic unauthorized submissions", () => {
  const view = show(false, true, "PLUGIN");
  expect(
    screen.getByRole("region", { name: "appearance.contrast.title" }),
  ).toBeTruthy();
  expect(
    screen.getByLabelText("appearance.colors.primary").matches(":disabled"),
  ).toBe(true);
  fireEvent.submit(view.container.querySelector("form")!);
  expect(api.post).not.toHaveBeenCalled();
  expect(api.patch).not.toHaveBeenCalled();
});
it("warns about poor contrast without preventing an explicit versioned save", async () => {
  const view = show();
  fireEvent.change(screen.getByLabelText("appearance.colors.textPrimary"), {
    target: { value: "#000000" },
  });
  fireEvent.click(screen.getByRole("button", { name: "appearance.save" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith(
      "/admin/themes/custom-one",
      expect.objectContaining({
        version: 3,
        tokens: expect.objectContaining({ textPrimary: "#000000" }),
      }),
    ),
  );
  await waitFor(() => expect(view.saved).toHaveBeenCalledTimes(1));
});
it("serializes repeated submits while the save request is still in flight", async () => {
  let finish!: (value: { data: unknown }) => void;
  vi.mocked(api.patch).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const view = show();
  fireEvent.change(screen.getByLabelText("appearance.name"), {
    target: { value: "Changed" },
  });
  fireEvent.submit(view.container.querySelector("form")!);
  fireEvent.submit(view.container.querySelector("form")!);
  expect(api.patch).toHaveBeenCalledTimes(1);
  finish({ data: {} });
  await waitFor(() => expect(view.saved).toHaveBeenCalledTimes(1));
});
it("keeps plugin palette controls immutable unless a custom copy is being created", () => {
  show(true, false, "PLUGIN");
  expect(
    (screen.getByLabelText("appearance.colors.primary") as HTMLInputElement)
      .disabled,
  ).toBe(true);
  expect(screen.getByText("appearance.cloneHint")).toBeTruthy();
});
it("keeps an unsuccessful draft editable and guarded instead of marking it as saved", async () => {
  vi.mocked(api.patch).mockRejectedValue(new Error("Offline"));
  const view = show();
  fireEvent.change(screen.getByLabelText("appearance.name"), {
    target: { value: "Unpublished" },
  });
  fireEvent.click(screen.getByRole("button", { name: "appearance.save" }));
  await screen.findByRole("alert");
  expect(
    (screen.getByLabelText("appearance.name") as HTMLInputElement).value,
  ).toBe("Unpublished");
  expect(
    (
      screen.getByRole("button", {
        name: "appearance.save",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  expect(unloadBlocked()).toBe(true);
  expect(view.saved).not.toHaveBeenCalled();
});
it("creates a custom copy without submitting the source theme revision", async () => {
  const view = show(true, true, "PLUGIN");
  expect(
    (screen.getByLabelText("appearance.colors.primary") as HTMLInputElement)
      .disabled,
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "appearance.save" }));
  await waitFor(() => expect(view.saved).toHaveBeenCalledTimes(1));
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(vi.mocked(api.post).mock.calls[0][0]).toBe("/admin/themes");
  expect(vi.mocked(api.post).mock.calls[0][1]).not.toHaveProperty("version");
  expect(api.patch).not.toHaveBeenCalled();
});
