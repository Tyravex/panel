// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_PANEL_UPDATE_SETTINGS } from "@shared/types";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { ConfigurationEditor } from "@/features/admin-settings/system/components/ConfigurationEditor";
import { configurationApi } from "@/features/admin-settings/system/api/configuration.api";
import { PanelUpdateSettingsFields } from "../components/PanelUpdateSettingsFields";
import { generalUpdateFields } from "../config/navigation";
vi.mock("@/features/admin-settings/system/api/configuration.api", () => ({
  configurationApi: {
    read: vi.fn(),
    preview: vi.fn(),
    save: vi.fn(),
    history: vi.fn(),
    export: vi.fn(),
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
const record = {
  section: "updates" as const,
  value: structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS),
  version: 3,
  updatedAt: null,
};
beforeEach(() => {
  vi.mocked(configurationApi.read).mockResolvedValue(record);
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "updates",
    version: 3,
    changes: [{ field: "automaticChecks", before: true, after: false }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
  vi.mocked(configurationApi.save).mockResolvedValue({
    ...record,
    version: 4,
    value: { ...record.value, automaticChecks: false },
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show(permissions: string[], scoped = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ConfigurationEditor
        section="updates"
        sessionKey="user:7"
        permissions={permissions}
        fields={scoped ? generalUpdateFields : undefined}
        renderFields={PanelUpdateSettingsFields}
        showHistory={false}
      />
    </QueryClientProvider>,
  );
}
it("previews an update policy and requires password confirmation before saving", async () => {
  show(["settings:read", "settings:manage"]);
  fireEvent.click(
    await screen.findByRole("checkbox", {
      name: "panelUpdates.fields.automaticChecks",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  await screen.findByRole("dialog");
  expect(configurationApi.preview).toHaveBeenCalledWith(
    "updates",
    expect.objectContaining({
      automaticChecks: false,
      automaticInstall: false,
    }),
    3,
  );
  expect(configurationApi.save).not.toHaveBeenCalled();
  const save = screen.getByRole("button", {
    name: "common.save",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "confirmation-only" } },
  );
  fireEvent.click(save);
  await waitFor(() =>
    expect(configurationApi.save).toHaveBeenCalledWith(
      "updates",
      expect.objectContaining({ automaticChecks: false }),
      3,
      "confirmation-only",
    ),
  );
});
it("resets only general fields and preserves the advanced installation window and version rules", async () => {
  vi.mocked(configurationApi.read).mockResolvedValue({
    ...record,
    value: {
      ...record.value,
      automaticChecks: false,
      pinnedVersion: "1.0.5",
      ignoredVersions: ["1.0.4"],
      windowStart: "23:00",
      windowEnd: "01:00",
      updateDays: [0],
    },
  });
  show(["settings:read", "settings:manage"], true);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminSettings.configuration.defaults",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  await waitFor(() =>
    expect(configurationApi.preview).toHaveBeenCalledWith(
      "updates",
      expect.objectContaining({
        automaticChecks: true,
        pinnedVersion: "1.0.5",
        ignoredVersions: ["1.0.4"],
        windowStart: "23:00",
        windowEnd: "01:00",
        updateDays: [0],
      }),
      3,
    ),
  );
});
it("offers no save action to readers and never fetches installation status", async () => {
  show(["settings:read"]);
  await screen.findByRole("checkbox", {
    name: "panelUpdates.fields.automaticChecks",
  });
  expect(
    screen.queryByRole("button", {
      name: "adminSettings.configuration.preview",
    }),
  ).toBeNull();
  expect(configurationApi.history).not.toHaveBeenCalled();
  expect(configurationApi.save).not.toHaveBeenCalled();
});
