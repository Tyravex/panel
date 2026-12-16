// @vitest-environment jsdom
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExplorerEntry } from "../../types/files.types";
import { ServiceFileEditor } from "../ServiceFileEditor";
import { FilesPreview } from "../files/FilesPreview";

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
const entry: ExplorerEntry = {
  path: "/.env",
  name: ".env",
  kind: "file",
  modified: "2026-11-27",
};

it("unmounts the sensitive editor while retaining its unsaved draft and save behavior", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const { container } = renderWithUnsavedChanges(
    <ServiceFileEditor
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
    <ServiceFileEditor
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

it("shows the canonical file returned by save and uses it as the clean baseline", async () => {
  const saved = "server-port=25565\nmotd=Hello\n";
  const onSave = vi.fn().mockResolvedValue(saved);
  renderWithUnsavedChanges(
    <ServiceFileEditor
      fileName="server.properties"
      filePath="/server.properties"
      initialContent="server-port=25565\n"
      isDemoMode={false}
      writable
      onBack={vi.fn()}
      onSave={onSave}
    />,
  );
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "File editor",
  });
  fireEvent.change(editor, {
    target: { value: "server-port=12345\nmotd=Hello\n" },
  });
  const save = screen.getByRole<HTMLButtonElement>("button", {
    name: "servers.files.editorUi.save",
  });
  fireEvent.click(save);
  await waitFor(() => expect(editor.value).toBe(saved));
  expect(save.disabled).toBe(true);
});

it("keeps a newer draft when canonical save completes after further typing", async () => {
  let resolve!: (value: string) => void;
  const onSave = vi.fn(
    () =>
      new Promise<string>((done) => {
        resolve = done;
      }),
  );
  renderWithUnsavedChanges(
    <ServiceFileEditor
      fileName="server.properties"
      filePath="/server.properties"
      initialContent="server-port=25565\n"
      isDemoMode={false}
      writable
      onBack={vi.fn()}
      onSave={onSave}
    />,
  );
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "File editor",
  });
  fireEvent.change(editor, {
    target: { value: "server-port=12345\nmotd=First\n" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "servers.files.editorUi.save" }),
  );
  fireEvent.change(editor, {
    target: { value: "server-port=12345\nmotd=Newer\n" },
  });
  await act(async () => resolve("server-port=25565\nmotd=First\n"));
  expect(editor.value).toContain("motd=Newer");
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: "servers.files.editorUi.save",
    }).disabled,
  ).toBe(false);
});
