// @vitest-environment jsdom
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ServiceFileEditor } from "../ServiceFileEditor";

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
      aria-label="File content"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
afterEach(cleanup);
const warns = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("File editor draft protection", () => {
  it("protects content, confirms reset and uses the last saved content as baseline", async () => {
    const save = vi.fn();
    renderWithUnsavedChanges(
      <ServiceFileEditor
        fileName="config.json"
        filePath="/config.json"
        initialContent="initial"
        isDemoMode
        onBack={vi.fn()}
        onSave={save}
      />,
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "draft" },
    });
    expect(warns()).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.reset" }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "common.cancel",
      }),
    );
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "draft",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.save" }),
    );
    expect(save).toHaveBeenCalledWith("draft");
    await waitFor(() => expect(warns()).toBe(false));
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "another draft" },
    });
    expect(warns()).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "servers.files.editorUi.reset" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "common.unsaved.discard" }),
    );
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "draft",
    );
    expect(warns()).toBe(false);
  });
});
