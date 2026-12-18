// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { configurationApi } from "../api/configuration.api";
import { ConfigurationEditor } from "../components/ConfigurationEditor";
import { securityViewFields } from "../config/configurationViews";
import { configurationKey } from "../hooks/useConfiguration";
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
  notifyManager.setScheduler(queueMicrotask);
  vi.mocked(configurationApi.read).mockResolvedValue(record);
});
afterEach(() => {
  cleanup();
  notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  vi.resetAllMocks();
});
function show(permissions: string[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    ...renderWithUnsavedChanges(
      <QueryClientProvider client={client}>
        <ConfigurationEditor
          section="maintenance"
          sessionKey="7:0"
          permissions={permissions}
        />
      </QueryClientProvider>,
    ),
    client,
  };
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

it("keeps the reviewed draft after a version conflict and clears the confirmation password", async () => {
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "maintenance",
    version: 0,
    changes: [{ field: "mode", before: "off", after: "banner" }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
  vi.mocked(configurationApi.save).mockRejectedValue({
    isAxiosError: true,
    response: { data: { message: "CONFIGURATION_CONFLICT" } },
  });
  show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  const password = await screen.findByLabelText(
    "adminSettings.configuration.confirmPassword",
  );
  fireEvent.change(password, { target: { value: "temporary-test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await screen.findAllByText(
    "adminSettings.configuration.CONFIGURATION_CONFLICT",
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect((password as HTMLInputElement).value).toBe("");
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
    "banner",
  );
  expect(configurationApi.save).toHaveBeenCalledOnce();
  expect(configurationApi.save).toHaveBeenCalledWith(
    "maintenance",
    { ...record.value, mode: "banner" },
    0,
    "temporary-test-password",
  );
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
it("keeps changes in a sticky review bar and discards only the unsaved draft", async () => {
  show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  const discard = screen.getByRole("button", {
    name: "adminSettings.workspace.discard",
  });
  expect(discard.closest("footer")?.className).toContain("sticky");
  expect(screen.getByText("adminSettings.workspace.unsaved")).toBeTruthy();
  fireEvent.click(discard);
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe("off");
  expect(screen.queryByText("adminSettings.workspace.unsaved")).toBeNull();
  expect(configurationApi.preview).not.toHaveBeenCalled();
  expect(configurationApi.save).not.toHaveBeenCalled();
});

it("preserves a dirty draft and its CAS baseline when reconnect refreshes a newer record", async () => {
  const view = show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  vi.mocked(configurationApi.read).mockResolvedValue({
    ...record,
    version: 1,
    value: { ...record.value, mode: "restricted" },
  });
  await act(async () => {
    await view.client.invalidateQueries({
      queryKey: configurationKey("maintenance", "7:0"),
    });
  });
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
    "banner",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  await waitFor(() =>
    expect(configurationApi.preview).toHaveBeenCalledWith(
      "maintenance",
      { ...record.value, mode: "banner" },
      0,
    ),
  );
});

it("preserves the review dialog and password during a newer background snapshot", async () => {
  vi.mocked(configurationApi.preview).mockResolvedValue({
    section: "maintenance",
    version: 0,
    changes: [{ field: "mode", before: "off", after: "banner" }],
    impact: { activeJobs: 0, queuedJobs: 0, runningSchedules: 0 },
  });
  const view = show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.configuration.preview" }),
  );
  const password = await screen.findByLabelText(
    "adminSettings.configuration.confirmPassword",
  );
  fireEvent.change(password, { target: { value: "typed-password" } });
  await act(async () => {
    view.client.setQueryData(configurationKey("maintenance", "7:0"), {
      ...record,
      version: 2,
    });
  });
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(
    (
      screen.getByLabelText(
        "adminSettings.configuration.confirmPassword",
      ) as HTMLInputElement
    ).value,
  ).toBe("typed-password");
  expect(configurationApi.save).not.toHaveBeenCalled();
});

it("adopts new snapshots only while pristine and after discarding a draft", async () => {
  const view = show(["maintenance:read", "maintenance:manage"]);
  await screen.findByRole("combobox");
  const next = {
    ...record,
    version: 1,
    value: { ...record.value, mode: "banner" as const },
  };
  await act(async () => {
    view.client.setQueryData(configurationKey("maintenance", "7:0"), next);
  });
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
    "banner",
  );
  expect(screen.queryByText("adminSettings.workspace.unsaved")).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "off" } });
  await act(async () => {
    view.client.setQueryData(configurationKey("maintenance", "7:0"), {
      ...next,
      version: 2,
      value: { ...record.value, mode: "restricted" },
    });
  });
  fireEvent.click(
    screen.getByRole("button", { name: "adminSettings.workspace.discard" }),
  );
  await waitFor(() =>
    expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
      "restricted",
    ),
  );
  expect(screen.queryByText("adminSettings.workspace.unsaved")).toBeNull();
});

it("keeps a dirty draft mounted after a failed reconnect request", async () => {
  const view = show(["maintenance:read", "maintenance:manage"]);
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  vi.mocked(configurationApi.read).mockRejectedValue(new Error("Offline"));
  await act(async () => {
    await view.client.invalidateQueries({
      queryKey: configurationKey("maintenance", "7:0"),
    });
  });
  expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
    "banner",
  );
  expect(screen.getByText("adminSettings.workspace.unsaved")).toBeTruthy();
});

it("resets drafts when the authenticated session key changes", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  function SessionHarness() {
    const [sessionKey, setSessionKey] = useState("7:0");
    return (
      <>
        <button onClick={() => setSessionKey("8:1")}>Switch session</button>
        <ConfigurationEditor
          section="maintenance"
          sessionKey={sessionKey}
          permissions={["maintenance:read", "maintenance:manage"]}
        />
      </>
    );
  }
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <SessionHarness />
    </QueryClientProvider>,
  );
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "banner" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Switch session" }));
  await waitFor(() =>
    expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
      "off",
    ),
  );
  expect(screen.queryByText("adminSettings.workspace.unsaved")).toBeNull();
});
