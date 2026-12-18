// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { configurationApi } from "../api/configuration.api";
import { SystemOverview } from "../components/SystemOverview";
import { ResourcePresetsEditor } from "../components/ResourcePresetsEditor";
import { ConfigurationFields } from "../components/ConfigurationFields";
import { configurationActivation } from "../lib/configurationActivation";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("../api/configuration.api", () => ({
  configurationApi: { read: vi.fn() },
}));
afterEach(cleanup);
it("keeps System focused on mail and resources while backup/history settings live elsewhere", async () => {
  vi.mocked(configurationApi.read).mockImplementation(async (section) => ({
    section,
    value: DEFAULT_CONFIGURATION[section],
    version: 0,
    updatedAt: null,
  }));
  render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <SystemOverview
          sessionKey="test"
          permissions={[
            "system:read",
            "system:manage",
            "security:read",
            "maintenance:read",
            "mail:read",
            "backup:read",
          ]}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toContain("/admin/settings/system/resources/edit"),
  );
  const targets = screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
  expect(targets).toContain("/admin/settings/system/mail/edit");
  for (const path of [
    "/admin/settings/security",
    "/admin/settings/maintenance",
    "/admin/settings/alerts",
    "/admin/settings/backups",
    "/admin/settings/backups/edit",
    "/admin/settings/backups/retention/edit",
    "/admin/settings/system/operations/edit",
  ])
    expect(targets).not.toContain(path);
});
it("edits named preset limits without changing existing services", () => {
  const onChange = vi.fn();
  render(
    <ResourcePresetsEditor
      disabled={false}
      value={[
        { id: "bot", name: "Bot", memoryMb: 512, cpuPercent: 10, diskMb: 1024 },
      ]}
      onChange={onChange}
    />,
  );
  fireEvent.change(
    screen.getByRole("spinbutton", {
      name: "adminServices.resources.memoryMb",
    }),
    { target: { value: "2048" } },
  );
  expect(onChange).toHaveBeenLastCalledWith([
    { id: "bot", name: "Bot", memoryMb: 2048, cpuPercent: 10, diskMb: 1024 },
  ]);
});
it("allows clearing optional session and storage limits", () => {
  const onChange = vi.fn();
  render(
    <ConfigurationFields
      value={{ maxConcurrentSessions: 5, storageLimitMb: 2048 }}
      disabled={false}
      onChange={onChange}
    />,
  );
  for (const field of ["maxConcurrentSessions", "storageLimitMb"]) {
    fireEvent.change(
      screen.getByRole("spinbutton", {
        name: new RegExp(`adminSettings.configuration.fields.${field}`),
      }),
      { target: { value: "" } },
    );
    expect(onChange).toHaveBeenLastCalledWith(field, null);
  }
});
it("does not add meaningless enable switches to resource or history settings", () => {
  for (const section of ["resources", "operations"] as const)
    expect(
      configurationActivation({
        section,
        value: DEFAULT_CONFIGURATION[section],
        version: 0,
        updatedAt: null,
      }),
    ).toBeNull();
});
