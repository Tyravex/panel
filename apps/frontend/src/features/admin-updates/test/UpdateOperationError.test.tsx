// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PanelUpdateInstallation } from "@shared/types";
import { UpdateOperationError } from "../components/UpdateOperationError";

afterEach(cleanup);

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      key === "panelUpdates.pluginCompatibility.versions"
        ? `${values?.installed} → ${values?.target}`
        : key,
  }),
}));

const row: PanelUpdateInstallation = {
  id: "test",
  operation: "PLAN",
  version: "1.0.0-rc.10",
  status: "FAILED",
  phase: "FAILED",
  progress: 100,
  error: "UPDATE_PLUGIN_COMPATIBILITY_REQUIRED",
  plan: null,
  createdAt: "2026-12-26T10:00:00Z",
  finishedAt: null,
};

describe("Update plugin compatibility diagnostics", () => {
  it("identifies the plugin and installed/target versions in a failed operation", () => {
    render(
      <UpdateOperationError
        row={{
          ...row,
          pluginConflicts: [
            {
              id: "tyravex.support-center",
              name: "Support Center",
              installedVersion: "0.4.0",
              targetVersion: "0.4.1",
              reason: "VERSION_UNSUPPORTED",
            },
          ],
        }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain("Support Center");
    expect(screen.getByText("0.4.0 → 0.4.1")).not.toBeNull();
  });
  it("supports old receipts without conflict details", () => {
    render(<UpdateOperationError row={row} />);
    expect(screen.getByRole("alert").textContent).toContain(
      "UPDATE_PLUGIN_COMPATIBILITY_REQUIRED",
    );
  });
  it("does not display errors for successful operations", () => {
    render(<UpdateOperationError row={{ ...row, error: null }} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
