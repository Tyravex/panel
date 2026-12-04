// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { EnvironmentFilePanel } from "../components/EnvironmentFilePanel";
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
      aria-label="file-editor"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
const api = { read: vi.fn(), write: vi.fn() },
  changed = vi.fn(),
  busy = vi.fn(),
  saved = vi.fn();
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  api.read.mockResolvedValue({
    text: "# comment\nTOKEN=old\n",
    hash: "original-hash",
    exists: true,
  });
  saved.mockResolvedValue(undefined);
});
const renderPanel = (readable = true) =>
  renderWithUnsavedChanges(
    <EnvironmentFilePanel
      serviceId="service-1"
      api={api}
      readable={readable}
      disabled={false}
      onEditingChange={changed}
      onBusyChange={busy}
      onSaved={saved}
    />,
  );
describe("Environment file editor", () => {
  it("does not read or create a file before installation", () => {
    renderPanel(false);
    expect(
      screen.getByText("services.environment.fileAfterInstall"),
    ).toBeTruthy();
    expect(api.read).not.toHaveBeenCalled();
    expect(api.write).not.toHaveBeenCalled();
  });
  it("creates a missing file only after an explicit action", async () => {
    api.read.mockResolvedValue({ text: "", hash: "", exists: false });
    api.write.mockResolvedValue({ text: "", hash: "empty-hash" });
    renderPanel();
    const create = await screen.findByRole("button", {
      name: "services.environment.createFile",
    });
    expect(api.write).not.toHaveBeenCalled();
    fireEvent.click(create);
    await waitFor(() =>
      expect(api.write).toHaveBeenCalledWith("service-1", "", ""),
    );
    expect(await screen.findByLabelText("file-editor")).toBeTruthy();
  });
  it("preserves a newer draft typed during save and uses the acknowledged hash on the next save", async () => {
    let complete!: (value: { hash: string; text: string }) => void;
    api.write
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValueOnce({ hash: "latest-hash", text: "TOKEN=latest\n" });
    renderPanel();
    const editor =
      await screen.findByLabelText<HTMLTextAreaElement>("file-editor");
    fireEvent.change(editor, { target: { value: "# comment\nTOKEN=new\n" } });
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.save" }),
    );
    expect(api.write).toHaveBeenCalledWith(
      "service-1",
      "# comment\nTOKEN=new\n",
      "original-hash",
    );
    fireEvent.change(editor, { target: { value: "TOKEN=latest\n" } });
    await act(async () =>
      complete({ hash: "saved-hash", text: "# comment\nTOKEN=new\n" }),
    );
    expect(editor.value).toBe("TOKEN=latest\n");
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.save" }),
    );
    await waitFor(() =>
      expect(api.write).toHaveBeenLastCalledWith(
        "service-1",
        "TOKEN=latest\n",
        "saved-hash",
      ),
    );
  });
  it("keeps the draft after a conflict and hides file contents in Privacy mode", async () => {
    api.write.mockRejectedValue(new Error("FILE_REVISION_CHANGED"));
    renderPanel();
    const editor =
      await screen.findByLabelText<HTMLTextAreaElement>("file-editor");
    fireEvent.change(editor, { target: { value: "TOKEN=keep-my-edit" } });
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.save" }),
    );
    await screen.findByText("services.live.errors.FILE_REVISION_CHANGED");
    expect(editor.value).toBe("TOKEN=keep-my-edit");
    expect(api.write).toHaveBeenCalledTimes(1);
    act(() => usePrivacyMode.getState().setEnabled(true));
    expect(screen.queryByLabelText("file-editor")).toBeNull();
  });
});
