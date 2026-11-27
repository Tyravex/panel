// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { ServiceEnvironmentForm } from "../ServiceEnvironmentForm";
const mocks = vi.hoisted(() => ({ t: (key: string) => key }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: mocks.t }) }));
const api = { load: vi.fn(), save: vi.fn() };
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  api.load.mockResolvedValue({
    variables: [{ name: "TOKEN", secret: true, required: true }],
    configured: ["TOKEN"],
    required: ["TOKEN"],
    missing: [],
    editable: true,
  });
  api.save.mockResolvedValue({ configured: ["TOKEN"] });
});
describe("Shared owner environment form", () => {
  it("masks revealed secrets and ordinary env values without discarding or saving edits", async () => {
    api.load.mockResolvedValue({
      variables: [
        { name: "TOKEN", secret: true, required: true },
        { name: "MODE", secret: false, required: false },
      ],
      configured: ["TOKEN"],
      required: ["TOKEN"],
      missing: [],
      editable: true,
      fileStatus: "loaded",
      fileValues: { TOKEN: "fixture-file-token", MODE: "development" },
    });
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={api} />,
    );
    const token = await screen.findByLabelText<HTMLInputElement>(/TOKEN/);
    const mode = screen.getByLabelText<HTMLInputElement>(/MODE/);
    fireEvent.click(
      screen.getByRole("button", { name: "services.envFile.show" }),
    );
    expect(token.type).toBe("text");
    fireEvent.change(token, { target: { value: "fixture-draft-token" } });
    act(() => usePrivacyMode.getState().setEnabled(true));
    expect(token.type).toBe("password");
    expect(mode.type).toBe("password");
    expect(token.value).toBe("fixture-draft-token");
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "services.envFile.show",
      }).disabled,
    ).toBe(true);
    expect(api.save).not.toHaveBeenCalled();
    expect(api.load).toHaveBeenCalledTimes(1);
    act(() => usePrivacyMode.getState().setEnabled(false));
    expect(mode.type).toBe("text");
    expect(token.value).toBe("fixture-draft-token");
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", {
        TOKEN: "fixture-draft-token",
      }),
    );
  });
  it("hides existing secrets and blocks installation while edits are unsaved or saving", async () => {
    const blocked = vi.fn();
    const saved = vi.fn();
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm
        serviceId="service-1"
        api={api}
        onEditingChange={blocked}
        onSaved={saved}
      />,
    );
    const input = await screen.findByLabelText(/TOKEN/);
    await waitFor(() => expect(blocked).toHaveBeenLastCalledWith(false));
    expect((input as HTMLInputElement).value).toBe("");
    fireEvent.change(input, { target: { value: "private-replacement" } });
    await waitFor(() => expect(blocked).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(api.save).toHaveBeenCalledWith("service-1", {
      TOKEN: "private-replacement",
    });
    await waitFor(() => expect(blocked).toHaveBeenLastCalledWith(false));
    expect((input as HTMLInputElement).value).toBe("");
  });
  it("discards local replacements without overwriting stored values", async () => {
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={api} />,
    );
    const input = await screen.findByLabelText(/TOKEN/);
    await waitFor(() =>
      expect((input as HTMLInputElement).disabled).toBe(false),
    );
    fireEvent.change(input, { target: { value: "replacement" } });
    fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
    expect((input as HTMLInputElement).value).toBe("");
    expect(api.save).not.toHaveBeenCalled();
  });
  it("disables edits when the server reports an active installation", async () => {
    api.load.mockResolvedValue({
      variables: [{ name: "TOKEN", secret: true, required: true }],
      configured: [],
      required: ["TOKEN"],
      missing: ["TOKEN"],
      editable: false,
    });
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={api} />,
    );
    const input = await screen.findByLabelText(/TOKEN/);
    await screen.findByText("services.installation.environment.locked");
    expect(input.closest("fieldset")?.disabled).toBe(true);
    expect(api.save).not.toHaveBeenCalled();
  });
  it("prefills masked file values but saves only the edited field", async () => {
    api.load.mockResolvedValue({
      variables: [
        { name: "TOKEN", secret: true, required: true },
        { name: "MODE", secret: false, required: false },
      ],
      configured: ["TOKEN"],
      required: ["TOKEN"],
      missing: [],
      editable: true,
      fileStatus: "loaded",
      fileValues: { TOKEN: "private-file-token", MODE: "development" },
    });
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={api} />,
    );
    const token = await screen.findByLabelText(/TOKEN/);
    await waitFor(() =>
      expect((token as HTMLInputElement).value).toBe("private-file-token"),
    );
    expect((token as HTMLInputElement).type).toBe("password");
    expect(
      (screen.getByRole("button", { name: "common.save" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText(/MODE/), {
      target: { value: "production" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", {
        MODE: "production",
      }),
    );
  });
  it("requires explicit application before importing file values and excludes system keys", async () => {
    api.load.mockResolvedValue({
      variables: [],
      configured: [],
      required: [],
      missing: [],
      editable: true,
      fileStatus: "loaded",
      fileValues: { BOT_MODE: "test", PATH: "/system" },
    });
    renderWithUnsavedChanges(
      <ServiceEnvironmentForm serviceId="service-1" api={api} />,
    );
    await screen.findByText("services.envFile.loaded");
    expect(api.save).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "services.envFile.apply" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith("service-1", { BOT_MODE: "test" }),
    );
  });
});
