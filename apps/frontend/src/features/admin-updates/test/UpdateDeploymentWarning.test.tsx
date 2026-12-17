// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PanelUpdateInstallation } from "@shared/types";
import { UpdateDeploymentWarning } from "../components/UpdateDeploymentWarning";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

const row: PanelUpdateInstallation = {
  id: "failed-deployment",
  operation: "INSTALL",
  version: "1.0.1",
  status: "FAILED",
  phase: "FAILED",
  progress: 0,
  error: "UPDATE_PACKAGE_UNAVAILABLE",
  plan: null,
  createdAt: new Date().toISOString(),
  finishedAt: null,
};

it("keeps installation failure visible with a link to the original receipt", () => {
  render(
    <MemoryRouter>
      <UpdateDeploymentWarning row={row} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(
    screen.getByText("panelUpdates.installErrors.UPDATE_PACKAGE_UNAVAILABLE"),
  ).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "/admin/updates?operation=failed-deployment",
  );
  expect(screen.queryByRole("list")).toBeNull();
});

it("keeps a rollback visible even when the operation receipt is marked successful", () => {
  render(
    <MemoryRouter>
      <UpdateDeploymentWarning
        row={{ ...row, phase: "ROLLED_BACK", status: "SUCCEEDED", error: null }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(
    screen.getByText("panelUpdates.deployment.phases.ROLLED_BACK"),
  ).toBeTruthy();
});

it("does not show a latest-deployment block for completed or active installations", () => {
  const view = render(
    <MemoryRouter>
      <UpdateDeploymentWarning
        row={{
          ...row,
          phase: "SUCCEEDED",
          status: "SUCCEEDED",
          healthVerified: true,
          error: null,
        }}
      />
    </MemoryRouter>,
  );
  expect(view.container.textContent).toBe("");
  view.rerender(
    <MemoryRouter>
      <UpdateDeploymentWarning
        row={{ ...row, phase: "STARTING", status: "RUNNING", error: null }}
      />
    </MemoryRouter>,
  );
  expect(view.container.textContent).toBe("");
});
