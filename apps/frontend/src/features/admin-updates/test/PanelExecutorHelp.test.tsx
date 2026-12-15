// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PanelExecutorHelp } from "../components/PanelExecutorHelp";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
afterEach(cleanup);
it("explains dependency waiting, last verified contact, next check and supervised operation", () => {
  render(
    <PanelExecutorHelp
      status={{
        available: false,
        reason: "EXECUTOR_WAITING_DOCKER",
        managed: true,
        lastContact: "2026-12-14T10:00:00Z",
        retryAt: "2026-12-14T10:01:00Z",
      }}
    />,
  );
  expect(screen.getByRole("status").textContent).toBe(
    "panelUpdates.executor.EXECUTOR_WAITING_DOCKER",
  );
  expect(screen.getByText("panelUpdates.hostHelp.managed")).toBeTruthy();
  expect(screen.getByText(/panelUpdates.hostHelp.lastContact/)).toBeTruthy();
  expect(screen.getByText(/panelUpdates.hostHelp.retryAt/)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "panelUpdates.hostHelp.documentation" })
      .getAttribute("href"),
  ).toContain("deployment/updater/README.md#autostart");
});
