// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { configurationApi } from "../api/configuration.api";
import { ConfigurationEditor } from "../components/ConfigurationEditor";
import { securityViewFields } from "../config/configurationViews";
vi.mock("../api/configuration.api", () => ({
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
  section: "maintenance" as const,
  value: DEFAULT_CONFIGURATION.maintenance,
  version: 0,
  updatedAt: null,
};
beforeEach(() => {
  vi.mocked(configurationApi.read).mockResolvedValue(record);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function show(permissions: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ConfigurationEditor
        section="maintenance"
        sessionKey="7:0"
        permissions={permissions}
      />
    </QueryClientProvider>,
  );
}
it("keeps a read-only section immutable and does not fetch history until expanded", async () => {
  show(["maintenance:read"]);
  const mode = (await screen.findByRole("combobox")) as HTMLSelectElement;
  expect(mode.closest("fieldset")?.disabled).toBe(true);
  expect(
    screen.queryByRole("button", {
      name: "adminSettings.configuration.preview",
    }),
  ).toBeNull();
  expect(configurationApi.history).not.toHaveBeenCalled();
  expect(configurationApi.save).not.toHaveBeenCalled();
});
it("requires preview and password before applying the exact configuration version", async () => {
  const value = {
    ...DEFAULT_CONFIGURATION.maintenance,
    mode: "banner" as const,
  };
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "maintenance",
    version: 0,
    changes: [{ field: "mode", before: "off", after: "banner" }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
  vi.mocked(configurationApi.save).mockResolvedValue({
    ...record,
    value,
    version: 1,
  });
  show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  await screen.findByRole("dialog");
  expect(configurationApi.save).not.toHaveBeenCalled();
  const save = screen.getByRole("button", {
    name: "common.save",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(
    screen.getByLabelText("adminSettings.configuration.confirmPassword"),
    { target: { value: "current-password" } },
  );
  fireEvent.click(save);
  await waitFor(() =>
    expect(configurationApi.save).toHaveBeenCalledWith(
      "maintenance",
      value,
      0,
      "current-password",
    ),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("resets only login fields without changing mandatory MFA or the session limit", async () => {
  const security = {
    ...DEFAULT_CONFIGURATION.security,
    loginIpLimit: 50,
    mfaEnabled: true,
    requireAdminMfa: true,
    mfaRequiredSince: "2026-11-26T00:00:00Z",
    maxIdleMinutes: 30,
  };
  vi.mocked(configurationApi.read).mockResolvedValue({
    section: "security",
    value: security,
    version: 2,
    updatedAt: null,
  });
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "security",
    version: 2,
    changes: [{ field: "loginIpLimit", before: 50, after: 30 }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ConfigurationEditor
        section="security"
        sessionKey="7:0"
        permissions={["security:read", "security:manage"]}
        fields={securityViewFields.login}
      />
    </QueryClientProvider>,
  );
  await screen.findAllByRole("spinbutton");
  expect(screen.getAllByRole("spinbutton")).toHaveLength(3);
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: "adminSettings.configuration.defaults",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  await screen.findByRole("dialog");
  expect(configurationApi.preview).toHaveBeenCalledWith(
    "security",
    { ...security, loginIpLimit: DEFAULT_CONFIGURATION.security.loginIpLimit },
    2,
  );
  expect(configurationApi.save).not.toHaveBeenCalled();
});
