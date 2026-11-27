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
import { ServerFileEditor } from "../ServerFileEditor";
import { FilesPreview } from "../files/FilesPreview";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import type { DemoEntry } from "../../types/files.types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@monaco-editor/react", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="File editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
beforeEach(() =>
  usePrivacyMode.setState({ enabled: false, hideEmails: false }),
);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const entry: DemoEntry = {
  path: "/.env",
  name: ".env",
  kind: "file",
  modified: "2026-11-27",
};

it("unmounts the sensitive editor while retaining its unsaved draft and save behavior", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const { container } = renderWithUnsavedChanges(
    <ServerFileEditor
      fileName=".env"
      filePath="/.env"
      initialContent="TOKEN=fixture-old"
      isDemoMode={false}
      writable
      onBack={vi.fn()}
      onSave={onSave}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "File editor" }), {
    target: { value: "TOKEN=fixture-draft" },
  });
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(container.innerHTML).not.toContain("fixture-draft");
  expect(screen.getByText("Navbar.Privacy.draftPreserved")).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(
    screen.getByRole<HTMLTextAreaElement>("textbox", { name: "File editor" })
      .value,
  ).toBe("TOKEN=fixture-draft");
  fireEvent.click(
    screen.getByRole("button", { name: "servers.files.editorUi.save" }),
  );
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith("TOKEN=fixture-draft"),
  );
});

it("keeps ordinary source files editable with privacy mode enabled", () => {
  usePrivacyMode.setState({ enabled: true });
  renderWithUnsavedChanges(
    <ServerFileEditor
      fileName="bot.js"
      filePath="/bot.js"
      initialContent="console.log('hello')"
      isDemoMode={false}
      writable
      onBack={vi.fn()}
    />,
  );
  expect(
    screen.getByRole<HTMLTextAreaElement>("textbox", { name: "File editor" })
      .value,
  ).toBe("console.log('hello')");
});

it("hides sensitive file previews while preserving explicit download and restoration", () => {
  const download = vi.fn();
  const { container } = render(
    <FilesPreview
      entry={entry}
      text="TOKEN=fixture-preview"
      onClose={vi.fn()}
      onDownload={download}
    />,
  );
  expect(screen.getByText("TOKEN=fixture-preview")).toBeTruthy();
  act(() => usePrivacyMode.getState().setEnabled(true));
  expect(container.innerHTML).not.toContain("fixture-preview");
  fireEvent.click(
    screen.getByRole("button", { name: "servers.files.preview.download" }),
  );
  expect(download).toHaveBeenCalledOnce();
  act(() => usePrivacyMode.getState().setEnabled(false));
  expect(screen.getByText("TOKEN=fixture-preview")).toBeTruthy();
});

it("does not render a late decoded secret after privacy mode is enabled", async () => {
  let resolve!: (bytes: ArrayBuffer) => void;
  const read = vi.fn(
    () =>
      new Promise<ArrayBuffer>((done) => {
        resolve = done;
      }),
  );
  const binary = new Blob(["TOKEN=fixture-async"]);
  Object.defineProperty(binary, "arrayBuffer", { value: read });
  const { container } = render(
    <FilesPreview
      entry={entry}
      binary={binary}
      onClose={vi.fn()}
      onDownload={vi.fn()}
    />,
  );
  await waitFor(() => expect(read).toHaveBeenCalledOnce());
  act(() => usePrivacyMode.getState().setEnabled(true));
  await act(async () =>
    resolve(new TextEncoder().encode("TOKEN=fixture-async").buffer),
  );
  expect(container.innerHTML).not.toContain("fixture-async");
  expect(screen.getByText("Navbar.Privacy.fileHidden")).toBeTruthy();
});

it("releases media preview URLs when the preview closes", () => {
  const createObjectURL = vi.fn().mockReturnValue("blob:fixture-image");
  const revokeObjectURL = vi.fn();
  vi.stubGlobal(
    "URL",
    Object.assign(class {}, { createObjectURL, revokeObjectURL }),
  );
  const { unmount } = render(
    <FilesPreview
      entry={{ ...entry, path: "/banner.png", name: "banner.png" }}
      binary={new Blob(["image"])}
      onClose={vi.fn()}
      onDownload={vi.fn()}
    />,
  );
  expect(screen.getByRole("img").getAttribute("src")).toBe(
    "blob:fixture-image",
  );
  unmount();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:fixture-image");
});
