// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { ServiceEnvironmentForm } from "../ServiceEnvironmentForm";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) =>
      options?.name ? key + ":" + options.name : key,
  }),
}));
const api = { load: vi.fn(), save: vi.fn() };
const base = {
  variables: [{ name: "TOKEN", secret: true, required: true, origin: "egg" }],
  stored: ["TOKEN"],
  configured: ["TOKEN"],
  required: ["TOKEN"],
  missing: [],
  editable: true,
};
const renderForm = () =>
  renderWithUnsavedChanges(
    <ServiceEnvironmentForm serviceId="service-1" api={api} />,
  );
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  api.load.mockResolvedValue(base);
  api.save.mockResolvedValue({ configured: ["TOKEN"] });
});
describe("Environment source separation and editing", () => {
  it("guards tab changes with unsaved panel edits and reads the file only after confirmation", async () => {
    const file = {
      read: vi.fn().mockResolvedValue({ text: "", hash: "", exists: false }),
      write: vi.fn(),
    };
    api.load.mockResolvedValue({ ...base, sourceFileReadable: true });
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={{ ...api, file }} />,
    );
    const token = await screen.findByLabelText("TOKEN", { exact: true });
    fireEvent.change(token, { target: { value: "keep-this-draft" } });
    fireEvent.click(
      screen.getByRole("button", { name: "services.environment.tabs.file" }),
    );
    expect(file.read).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "common.unsaved.discard" }),
    );
    await waitFor(() => expect(file.read).toHaveBeenCalledOnce());
    expect(api.save).not.toHaveBeenCalled();
  });
  it("never presents a file value as the saved panel secret and sends only explicit replacements", async () => {
    api.load.mockResolvedValue({
      ...base,
      fileStatus: "loaded",
      fileValues: { TOKEN: "private-file-token" },
    });
    renderForm();
    const token = await screen.findByLabelText<HTMLInputElement>("TOKEN", {
      exact: true,
    });
    expect(token.value).toBe("");
    expect(token.type).toBe("password");
    expect(screen.getByText("services.environment.sources.both")).toBeTruthy();
    expect(screen.queryByDisplayValue("private-file-token")).toBeNull();
    fireEvent.change(token, { target: { value: "replacement" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", {
        TOKEN: "replacement",
      }),
    );
    await waitFor(() => expect(token.value).toBe(""));
  });
  it("masks revealed file values when Privacy mode is enabled without changing the draft", async () => {
    api.load.mockResolvedValue({
      ...base,
      variables: [
        ...base.variables,
        { name: "MODE", required: false, secret: false, origin: "egg" },
      ],
      fileValues: { FILE_TOKEN: "file-token", MODE: "development" },
      fileStatus: "loaded",
    });
    renderForm();
    const input = await screen.findByLabelText<HTMLInputElement>("FILE_TOKEN", {
      exact: true,
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.showValue:FILE_TOKEN",
      }),
    );
    expect(input.type).toBe("text");
    const mode = screen.getByLabelText<HTMLInputElement>("MODE", {
      exact: true,
    });
    expect(mode.type).toBe("text");
    expect(
      screen.queryByRole("button", {
        name: "services.environment.showValue:MODE",
      }),
    ).toBeNull();
    act(() => usePrivacyMode.getState().setEnabled(true));
    expect(input.type).toBe("password");
    expect(mode.type).toBe("password");
    expect(input.value).toBe("file-token");
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "services.environment.showValue:FILE_TOKEN",
      }).disabled,
    ).toBe(true);
    expect(api.save).not.toHaveBeenCalled();
  });
  it("does not offer removal of a panel value that exists only in the file", async () => {
    api.load.mockResolvedValue({
      ...base,
      variables: [],
      stored: [],
      configured: [],
      fileValues: { FILE_ONLY: "file-value" },
    });
    renderForm();
    const field = await screen.findByLabelText("FILE_ONLY", { exact: true });
    const row = field.closest("[data-environment-row]") as HTMLElement;
    expect(
      within(row).queryByRole("button", { name: /removeVariable/ }),
    ).toBeNull();
    fireEvent.click(
      within(row).getByRole("button", {
        name: "services.environment.useFileValue",
      }),
    );
    expect(api.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", {
        FILE_ONLY: "file-value",
      }),
    );
  });
  it("deletes only a panel override through null and supports undo without touching the file", async () => {
    renderForm();
    await screen.findByLabelText("TOKEN", { exact: true });
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.removeVariable:TOKEN",
      }),
    );
    expect(
      screen.getByText("services.environment.status.removing"),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.undoVariable:TOKEN",
      }),
    );
    expect(
      screen.queryByText("services.environment.status.removing"),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.removeVariable:TOKEN",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", { TOKEN: null }),
    );
  });
  it("discards replacements without overwriting stored values", async () => {
    renderForm();
    const input = await screen.findByLabelText<HTMLInputElement>("TOKEN", {
      exact: true,
    });
    fireEvent.change(input, { target: { value: "replacement" } });
    fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
    expect(input.value).toBe("");
    expect(api.save).not.toHaveBeenCalled();
  });
  it("blocks all writes when installation metadata locks the environment", async () => {
    api.load.mockResolvedValue({ ...base, editable: false });
    renderForm();
    const input = await screen.findByLabelText("TOKEN", { exact: true });
    expect(input.closest("fieldset")?.disabled).toBe(true);
    expect(
      screen.getByText("services.installation.environment.locked"),
    ).toBeTruthy();
    expect(api.save).not.toHaveBeenCalled();
  });
  it("previews selected imports, excludes system names and preserves panel values by default", async () => {
    api.load.mockResolvedValue({
      ...base,
      fileStatus: "loaded",
      fileValues: {
        TOKEN: "different-file-value",
        BOT_MODE: "test",
        PATH: "/system",
      },
    });
    renderForm();
    await screen.findByLabelText("TOKEN", { exact: true });
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.importFromFile",
      }),
    );
    const dialog = screen.getByRole("dialog");
    const token = within(dialog).getByRole<HTMLInputElement>("checkbox", {
      name: /TOKEN/,
    });
    const path = within(dialog).getByRole<HTMLInputElement>("checkbox", {
      name: /PATH/,
    });
    expect(token.checked).toBe(false);
    expect(path.disabled).toBe(true);
    expect(api.save).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "services.environment.stageSelected",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", { BOT_MODE: "test" }),
    );
  });
  it("adds uppercase custom names through a modal and rejects Egg collisions", async () => {
    renderForm();
    await screen.findByLabelText("TOKEN", { exact: true });
    fireEvent.click(
      screen.getByRole("button", { name: "services.live.addVariable" }),
    );
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("services.live.variableName");
    fireEvent.change(name, { target: { value: "token" } });
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "services.environment.addToDraft",
      }),
    );
    expect(
      within(dialog).getByText("services.environment.errors.duplicate"),
    ).toBeTruthy();
    fireEvent.change(name, { target: { value: "bot_mode" } });
    fireEvent.change(
      within(dialog).getByLabelText("services.environment.value"),
      { target: { value: "development" } },
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "services.environment.addToDraft",
      }),
    );
    expect(
      await screen.findByLabelText("BOT_MODE", { exact: true }),
    ).toBeTruthy();
    expect(api.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", {
        BOT_MODE: "development",
      }),
    );
  });
  it("filters by name and custom origin without searching secret contents", async () => {
    api.load.mockResolvedValue({
      ...base,
      fileValues: { CUSTOM: "search-sensitive-value" },
    });
    renderForm();
    await screen.findByLabelText("TOKEN", { exact: true });
    fireEvent.change(screen.getByLabelText("services.environment.filter"), {
      target: { value: "custom" },
    });
    expect(screen.queryByLabelText("TOKEN", { exact: true })).toBeNull();
    expect(screen.getByLabelText("CUSTOM", { exact: true })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("services.environment.search"), {
      target: { value: "search-sensitive-value" },
    });
    expect(screen.getByText("services.environment.noResults")).toBeTruthy();
  });
  it("keeps empty saved values removable while required fields remain missing", async () => {
    api.load.mockResolvedValue({
      ...base,
      stored: ["TOKEN"],
      configured: [],
      missing: ["TOKEN"],
    });
    renderForm();
    await screen.findByLabelText("TOKEN", { exact: true });
    expect(
      screen.getByText("services.environment.status.missing"),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "services.environment.removeVariable:TOKEN",
      }),
    ).toBeTruthy();
  });
});
