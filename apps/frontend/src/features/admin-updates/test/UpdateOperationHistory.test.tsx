// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PanelUpdateInstallation } from "@shared/types";
import { UpdateOperationHistory } from "../components/history/UpdateOperationHistory";

const state = vi.hoisted(() => ({
  operations: [] as PanelUpdateInstallation[],
  permissions: ["backup:read"],
}));

vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ user: { permissions: state.permissions } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
vi.mock("../hooks/usePanelInstaller", () => ({
  usePanelInstaller: () => ({
    data: { operations: state.operations },
    isPending: false,
    isError: false,
    reconnecting: false,
  }),
}));

const installed: PanelUpdateInstallation = {
  id: "installed-release",
  operation: "INSTALL",
  version: "1.0.0-rc.6",
  status: "SUCCEEDED",
  phase: "SUCCEEDED",
  healthVerified: true,
  progress: 100,
  error: null,
  plan: null,
  backupId: "safety-backup",
  createdAt: "2026-12-17T08:17:06Z",
  finishedAt: "2026-12-17T08:18:06Z",
};
const failedPlan: PanelUpdateInstallation = {
  ...installed,
  id: "old-failed-plan",
  operation: "PLAN",
  status: "FAILED",
  phase: "FAILED",
  healthVerified: false,
  backupId: null,
  error: "UPDATE_RELEASE_ASSETS_UNAVAILABLE",
  createdAt: "2026-12-16T21:56:17Z",
  finishedAt: "2026-12-16T21:56:21Z",
};

afterEach(() => {
  cleanup();
  state.permissions = ["backup:read"];
  state.operations = [];
});

function tree() {
  return (
    <MemoryRouter>
      <UpdateOperationHistory />
    </MemoryRouter>
  );
}
function details() {
  const section = screen
    .getByRole("heading", { name: "panelUpdates.workspace.deploymentDetails" })
    .closest("section");
  if (!section) throw new Error("Operation details are missing");
  return within(section);
}

it("explains missing saved history without claiming an update was never requested", () => {
  render(tree());
  expect(screen.getByText("panelUpdates.installer.empty")).toBeTruthy();
  expect(
    screen.queryByText("panelUpdates.workspace.history.noMatches"),
  ).toBeNull();
});

it("distinguishes an empty search result from missing saved history", () => {
  state.operations = [installed];
  render(tree());
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "no-such-version" },
  });
  expect(
    screen.getByText("panelUpdates.workspace.history.noMatches"),
  ).toBeTruthy();
  expect(screen.queryByText("panelUpdates.installer.empty")).toBeNull();
});

it("identifies the selected old failure without confusing it with the latest successful installation", () => {
  state.operations = [installed, failedPlan];
  const view = render(tree());
  expect(details().getByRole("heading", { level: 3 }).textContent).toBe(
    "panelUpdates.installer.operations.INSTALL · 1.0.0-rc.6",
  );
  expect(details().queryByRole("alert")).toBeNull();

  const old = screen.getByRole("button", {
    name: /panelUpdates.installer.operations.PLAN/,
  });
  fireEvent.click(old);
  expect(old.getAttribute("aria-pressed")).toBe("true");
  expect(details().getByRole("heading", { level: 3 }).textContent).toBe(
    "panelUpdates.installer.operations.PLAN · 1.0.0-rc.6",
  );
  expect(details().getByText(failedPlan.id)).toBeTruthy();
  expect(
    details().getByText("panelUpdates.installer.phases.FAILED"),
  ).toBeTruthy();
  const date = details()
    .getByText(new Date(failedPlan.createdAt).toLocaleString("en"))
    .closest("time");
  expect(date?.getAttribute("datetime")).toBe(failedPlan.createdAt);
  expect(details().getByRole("alert").textContent).toContain(
    "panelUpdates.installErrors.UPDATE_RELEASE_ASSETS_UNAVAILABLE",
  );

  // Polling must preserve an explicitly selected receipt rather than showing
  // the newest installation's title alongside an older operation's error.
  state.operations = [{ ...installed }, { ...failedPlan }];
  view.rerender(tree());
  expect(details().getByText(failedPlan.id)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /operations.INSTALL/ }));
  expect(details().getByText(installed.id)).toBeTruthy();
  expect(
    details().getByText("panelUpdates.installer.status.SUCCEEDED"),
  ).toBeTruthy();
  expect(details().queryByRole("alert")).toBeNull();
});

it("uses warning status for a restored release and keeps its receipt link", () => {
  state.operations = [{ ...installed, status: "FAILED", phase: "ROLLED_BACK" }];
  render(tree());
  const label = details().getByText(
    "panelUpdates.deployment.phases.ROLLED_BACK",
  );
  expect(label.className).toContain("amber");
  expect(screen.queryByText("panelUpdates.installer.status.FAILED")).toBeNull();
  expect(
    details()
      .getByRole("link", {
        name: "panelUpdates.workspace.history.openDeployment",
      })
      .getAttribute("href"),
  ).toBe("/admin/updates?operation=installed-release");
});

it("does not offer backup access when the current account cannot read backups", () => {
  state.operations = [installed];
  state.permissions = [];
  render(tree());
  expect(
    details().queryByRole("link", {
      name: "panelUpdates.installer.openBackups",
    }),
  ).toBeNull();
});
