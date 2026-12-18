// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { AlertRulesOverview } from "../AlertRulesOverview";
import { configurationApi } from "../../system/api/configuration.api";
import { alertTestApi } from "../api/alertTest.api";
vi.mock("../../system/api/configuration.api", () => ({
  configurationApi: { read: vi.fn(), preview: vi.fn(), save: vi.fn() },
}));
vi.mock("../api/alertTest.api", () => ({ alertTestApi: { send: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show(manage = false) {
  vi.mocked(configurationApi.read).mockResolvedValue({
    section: "alerts",
    value: {
      ...DEFAULT_CONFIGURATION.alerts,
      enabled: false,
      jobFailures: false,
    },
    version: 0,
    updatedAt: null,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <AlertRulesOverview
          permissions={
            manage ? ["system:read", "system:manage"] : ["system:read"]
          }
          sessionKey="7:0"
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("distinguishes configured rules paused by the global switch from disabled individual rules", async () => {
  show();
  const table = await screen.findByRole("region", {
    name: "adminSettings.changePreview.monitoringRules",
  });
  expect(
    within(table).getAllByText("adminSettings.workspace.configuredPaused"),
  ).toHaveLength(6);
  expect(
    within(table).getAllByText("adminSettings.overview.disabled"),
  ).toHaveLength(1);
  expect(screen.getByText("adminSettings.workspace.alertsPaused")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "adminSettings.workspace.testAlert" }),
  ).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "adminSettings.overview.details" })
      .getAttribute("href"),
  ).toBe("/admin/settings/alerts/edit");
  expect(
    screen.getByText("adminSettings.configuration.fields.recipientPermissions"),
  ).toBeTruthy();
  expect(
    screen.getByText("adminSettings.alertRules.recipients.system"),
  ).toBeTruthy();
  expect(
    screen.getByText(
      "adminSettings.configuration.fields.repeatIntervalMinutes",
    ),
  ).toBeTruthy();
  expect(
    screen.getByText("adminSettings.configuration.fields.notifyRecovery"),
  ).toBeTruthy();
});
it("confirms a test independently of activation and exposes queued operation history", async () => {
  vi.mocked(alertTestApi.send).mockResolvedValue({
    id: "test-alert",
    status: "PENDING",
  });
  show(true);
  await screen.findByRole("region", {
    name: "adminSettings.changePreview.monitoringRules",
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.workspace.testAlert" }),
  );
  const dialog = screen.getByRole("dialog");
  expect(
    (
      within(dialog).getByRole("button", {
        name: "common.confirm",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(alertTestApi.send).not.toHaveBeenCalled();
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "test-password" } },
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "common.confirm" }),
  );
  await waitFor(() =>
    expect(alertTestApi.send).toHaveBeenCalledWith("test-password", {
      severity: "info",
      channel: "panel",
      category: "GENERAL",
    }),
  );
  await screen.findByText("adminSettings.workspace.testQueued");
  expect(
    screen
      .getByRole("link", { name: "adminSettings.workspace.viewOperations" })
      .getAttribute("href"),
  ).toBe("/admin/operations?kind=SYSTEM_ALERT");
  expect(configurationApi.save).not.toHaveBeenCalled();
});
it("clears the password after a failed test without claiming delivery", async () => {
  vi.mocked(alertTestApi.send).mockRejectedValue(
    new Error("PASSWORD_CONFIRMATION_INCORRECT"),
  );
  show(true);
  await screen.findByRole("region", {
    name: "adminSettings.changePreview.monitoringRules",
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.workspace.testAlert" }),
  );
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "incorrect" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "common.confirm" }));
  await screen.findByText("adminSettings.workspace.testFailed");
  expect(
    (
      screen.getByLabelText(
        "adminSettings.configuration.confirmPassword",
      ) as HTMLInputElement
    ).value,
  ).toBe("");
  expect(screen.queryByText("adminSettings.workspace.testQueued")).toBeNull();
  expect(screen.getByRole("dialog")).toBeTruthy();
});
