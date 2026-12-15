// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PanelUpdateInstallation } from "@shared/types";
import { PanelDeploymentCenter } from "../components/PanelDeploymentCenter";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
afterEach(cleanup);
const row: PanelUpdateInstallation = {
  id: "id",
  version: "1.0.1",
  operation: "INSTALL",
  phase: "STARTING",
  status: "RUNNING",
  progress: 85,
  completedStages: ["download", "verify", "backup", "install", "migrate"],
  plan: null,
  error: null,
  createdAt: new Date().toISOString(),
  finishedAt: null,
};
it("shows reconnecting without a false failed or success message", () => {
  render(
    <MemoryRouter>
      <PanelDeploymentCenter row={row} reconnecting />
    </MemoryRouter>,
  );
  expect(
    screen.getByText("panelUpdates.deployment.phases.RECONNECTING"),
  ).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getAllByRole("listitem")).toHaveLength(7);
});
it("offers the completion link only for a health-verified receipt", () => {
  const view = render(
    <MemoryRouter>
      <PanelDeploymentCenter
        row={{ ...row, phase: "SUCCEEDED", status: "SUCCEEDED" }}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByRole("link")).toBeNull();
  view.rerender(
    <MemoryRouter>
      <PanelDeploymentCenter
        row={{
          ...row,
          phase: "SUCCEEDED",
          status: "SUCCEEDED",
          healthVerified: true,
        }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("link", { name: "panelUpdates.deployment.openPanel" }),
  ).toBeTruthy();
});
