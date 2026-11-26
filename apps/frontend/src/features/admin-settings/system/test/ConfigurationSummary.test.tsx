// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DEFAULT_CONFIGURATION,
  type ConfigurationRecord,
  type ConfigurationSection,
} from "@shared/types";
import { ConfigurationSummary } from "../components/ConfigurationSummary";
import { configurationApi } from "../api/configuration.api";
import {
  configurationActivation,
  scopeConfigurationDraft,
} from "../lib/configurationActivation";
import {
  securityViewFields,
  type SecurityView,
} from "../config/configurationViews";
vi.mock("../api/configuration.api", () => ({
  configurationApi: {
    read: vi.fn(),
    preview: vi.fn(),
    save: vi.fn(),
    history: vi.fn(),
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const record = (
  section: ConfigurationSection,
  patch: Record<string, unknown> = {},
): ConfigurationRecord =>
  ({
    section,
    value: { ...DEFAULT_CONFIGURATION[section], ...patch },
    version: 2,
    updatedAt: null,
  }) as ConfigurationRecord;
function show(
  value: ConfigurationRecord,
  permissions: string[],
  view?: SecurityView,
) {
  vi.mocked(configurationApi.read).mockResolvedValue(value);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ConfigurationSummary
          section={value.section}
          sessionKey="7:0"
          permissions={permissions}
          view={view}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "backups",
    version: 2,
    changes: [{ field: "enabled", before: false, after: true }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("shows backup scheduling as a summary, with a separate editor and no inline inputs", async () => {
  show(record("backups"), ["backup:read", "backup:manage"]);
  await screen.findByText("adminSettings.overview.scheduleDisabled");
  expect(
    screen
      .getByRole("link", { name: "adminSettings.overview.edit" })
      .getAttribute("href"),
  ).toBe("/admin/settings/system/backups/edit");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(configurationApi.save).not.toHaveBeenCalled();
});
it("requires a reviewed change and password before enabling only scheduled backups", async () => {
  const initial = record("backups", { retentionCount: 12 });
  vi.mocked(configurationApi.save).mockResolvedValue({
    ...initial,
    value: { ...initial.value, enabled: true },
    version: 3,
  } as ConfigurationRecord);
  show(initial, ["backup:read", "backup:manage"]);
  await screen.findByText("adminSettings.overview.scheduleDisabled");
  fireEvent.click(
    screen.getByRole("button", {
      name: "adminSettings.overview.enable: adminSettings.overview.activationLabels.backups",
    }),
  );
  await screen.findByRole("dialog");
  expect(configurationApi.save).not.toHaveBeenCalled();
  const confirm = screen.getByRole("button", {
    name: "common.confirm",
  }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "current-password" } },
  );
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(configurationApi.save).toHaveBeenCalledWith(
      "backups",
      { ...initial.value, enabled: true },
      2,
      "current-password",
    ),
  );
  await screen.findByText("adminSettings.overview.scheduleEnabled");
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("does not offer activation controls to readers", async () => {
  show(record("backups"), ["backup:read"]);
  await screen.findByText("adminSettings.overview.scheduleDisabled");
  expect(
    screen.getByRole("link", { name: "adminSettings.overview.details" }),
  ).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});
it("requires mail configuration before allowing activation", async () => {
  show(record("mail"), ["mail:read", "mail:manage"]);
  await screen.findByText("adminSettings.overview.configureFirst");
  expect(
    (
      screen.getByRole("button", {
        name: "adminSettings.overview.enable: adminSettings.overview.activationLabels.mail",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(configurationApi.preview).not.toHaveBeenCalled();
});
it("does not introduce a global disable switch for login protection", async () => {
  show(record("security"), ["security:read", "security:manage"], "login");
  await screen.findByText("adminSettings.overview.alwaysActive");
  expect(screen.queryByRole("button")).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "adminSettings.overview.edit" })
      .getAttribute("href"),
  ).toBe("/admin/settings/security/login");
});
it("prevents disabling enrollment while administrator MFA is still mandatory", async () => {
  show(
    record("security", {
      mfaEnabled: true,
      requireAdminMfa: true,
      mfaRequiredSince: "2026-11-26T00:00:00Z",
    }),
    ["security:read", "security:manage"],
    "mfa",
  );
  await screen.findByText("adminSettings.overview.mfaDisableBlocked");
  expect(
    (
      screen.getByRole("button", {
        name: "adminSettings.overview.disable: adminSettings.overview.activationLabels.security",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
it("opens explicit maintenance configuration when enabling an unconfigured maintenance window", async () => {
  show(record("maintenance"), ["maintenance:read", "maintenance:manage"]);
  await screen.findByText("adminSettings.overview.maintenance.off");
  expect(
    screen
      .getByRole("link", {
        name: "adminSettings.overview.enable: adminSettings.overview.activationLabels.maintenance",
      })
      .getAttribute("href"),
  ).toBe("/admin/settings/maintenance/edit");
  expect(configurationApi.preview).not.toHaveBeenCalled();
});
it("does not relax MFA or session policy when loading defaults for login protection", () => {
  const original = {
    ...DEFAULT_CONFIGURATION.security,
    mfaEnabled: true,
    requireAdminMfa: true,
    mfaRequiredSince: "2026-11-26T00:00:00Z",
    maxIdleMinutes: 30,
    loginIpLimit: 50,
  };
  const scoped = scopeConfigurationDraft(
    original,
    { ...DEFAULT_CONFIGURATION.security },
    securityViewFields.login,
  );
  expect(scoped).toEqual({
    ...original,
    loginIpLimit: DEFAULT_CONFIGURATION.security.loginIpLimit,
  });
});
it("disabling maintenance preserves the saved schedule and does not change other configuration sections", () => {
  const value = record("maintenance", {
    mode: "read-only",
    startsAt: "2099-01-01T00:00:00Z",
    endsAt: "2099-01-02T00:00:00Z",
  });
  expect(configurationActivation(value)?.value).toEqual({
    ...value.value,
    mode: "off",
  });
  expect(configurationActivation(record("security"), "sessions")).toBeNull();
});
it("requires an explicit new maintenance window when the saved window has expired", () => {
  expect(
    configurationActivation(
      record("maintenance", {
        mode: "restricted",
        endsAt: "2026-01-01T00:00:00Z",
      }),
      undefined,
      Date.parse("2026-11-26T00:00:00Z"),
    ),
  ).toMatchObject({ enabled: false, value: null });
});
it("does not change the saved activation state when password confirmation fails", async () => {
  vi.mocked(configurationApi.save).mockRejectedValue(
    new Error("PASSWORD_CONFIRMATION_INCORRECT"),
  );
  show(record("backups"), ["backup:read", "backup:manage"]);
  await screen.findByText("adminSettings.overview.scheduleDisabled");
  fireEvent.click(
    screen.getByRole("button", {
      name: "adminSettings.overview.enable: adminSettings.overview.activationLabels.backups",
    }),
  );
  await screen.findByRole("dialog");
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "incorrect" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "common.confirm" }));
  await screen.findByText("adminSettings.configuration.saveError");
  expect(
    (
      screen.getByLabelText(
        "adminSettings.configuration.confirmPassword",
      ) as HTMLInputElement
    ).value,
  ).toBe("");
  expect(
    screen.getByText("adminSettings.overview.scheduleDisabled"),
  ).toBeTruthy();
  expect(screen.getByRole("dialog")).toBeTruthy();
});
