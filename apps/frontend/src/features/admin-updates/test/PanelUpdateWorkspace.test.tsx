// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { PanelUpdateWorkspace } from "../PanelUpdateWorkspace";
const state = vi.hoisted(() => ({ status: "RUNNING", verified: false }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({
      user: { id: 1, permissions: ["settings:read"] },
      sessionVersion: 1,
    }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
vi.mock("../hooks/usePanelInstaller", () => ({
  usePanelInstaller: () => ({
    data: {
      operations: [
        {
          id: "active-operation",
          operation: "INSTALL",
          version: "1.0.1",
          phase: state.verified ? "SUCCEEDED" : "STARTING",
          status: state.status,
          healthVerified: state.verified,
          progress: 71,
          completedStages: [],
        },
      ],
    },
    reconnecting: false,
  }),
}));
vi.mock("../PanelUpdates", () => ({
  PanelUpdates: () => <div>normal-updates</div>,
}));
vi.mock("../components/PanelUpdateHistory", () => ({
  PanelUpdateHistory: () => <div>history</div>,
}));
afterEach(cleanup);
function Location() {
  return <output>{useLocation().search}</output>;
}
it("focuses the active operation and retains the same view until verified completion", async () => {
  state.status = "RUNNING";
  state.verified = false;
  const tree = () => (
    <MemoryRouter>
      <PanelUpdateWorkspace />
      <Location />
    </MemoryRouter>
  );
  const view = render(tree());
  await screen.findByText("?operation=active-operation");
  expect(screen.queryByText("normal-updates")).toBeNull();
  state.status = "SUCCEEDED";
  state.verified = true;
  view.rerender(tree());
  expect(
    screen.getByText("panelUpdates.deployment.phases.COMPLETED"),
  ).toBeTruthy();
});

it("opens the overview normally after returning from a completed deployment", () => {
  state.status = "SUCCEEDED";
  state.verified = true;
  render(
    <MemoryRouter>
      <PanelUpdateWorkspace />
      <Location />
    </MemoryRouter>,
  );
  expect(screen.getByText("normal-updates")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "panelUpdates.workspace.tabs.history" }),
  ).toBeTruthy();
  expect(screen.queryByText("?operation=active-operation")).toBeNull();
});
