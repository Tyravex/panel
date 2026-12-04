// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EnvironmentImportDialog } from "../components/EnvironmentImportDialog";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
describe("Environment import preview", () => {
  it("rejects duplicate file keys before staging any changes", async () => {
    const apply = vi.fn();
    render(
      <EnvironmentImportDialog
        declared={new Set()}
        stored={[]}
        changed={[]}
        onApply={apply}
        onClose={vi.fn()}
      />,
    );
    const file = new File(["TOKEN=one\nTOKEN=two"], ".env");
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve("TOKEN=one\nTOKEN=two"),
    });
    fireEvent.change(screen.getByLabelText("services.live.importEnv"), {
      target: { files: [file] },
    });
    expect(
      await screen.findByText("services.environment.errors.duplicateFile"),
    ).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();
  });
  it("requires an explicit selection to overwrite drafts and never displays imported secrets", () => {
    const apply = vi.fn(() => true),
      close = vi.fn();
    render(
      <EnvironmentImportDialog
        initial={{ TOKEN: "private-imported-secret", PATH: "/system" }}
        declared={new Set(["TOKEN"])}
        stored={[]}
        changed={["TOKEN"]}
        onApply={apply}
        onClose={close}
      />,
    );
    const token = screen.getByRole<HTMLInputElement>("checkbox", {
      name: /TOKEN/,
    });
    expect(token.checked).toBe(false);
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", { name: /PATH/ }).disabled,
    ).toBe(true);
    expect(document.body.textContent).not.toContain("private-imported-secret");
    fireEvent.click(token);
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.stageSelected",
      }),
    );
    expect(apply).toHaveBeenCalledWith({ TOKEN: "private-imported-secret" });
    expect(close).toHaveBeenCalledOnce();
  });
  it("keeps the preview open and shows a limit error when staging is rejected", () => {
    const close = vi.fn();
    render(
      <EnvironmentImportDialog
        initial={{ NEW_KEY: "value" }}
        declared={new Set()}
        stored={[]}
        changed={[]}
        onApply={() => false}
        onClose={close}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.environment.stageSelected",
      }),
    );
    expect(screen.getByText("services.environment.errors.limit")).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });
});
