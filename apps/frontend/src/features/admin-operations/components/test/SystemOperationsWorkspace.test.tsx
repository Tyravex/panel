// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type {
  SystemOperationHistory,
  SystemOperationHistoryQuery,
  SystemTaskSummary,
} from "@shared/types";
import { SystemOperationsWorkspace } from "../SystemOperationsWorkspace";

const api = vi.hoisted(() => ({
  history: vi.fn(),
  backups: vi.fn(),
  mail: vi.fn(),
  create: vi.fn(),
  verify: vi.fn(),
  download: vi.fn(),
  testMail: vi.fn(),
  verifyMail: vi.fn(),
}));
vi.mock("../../api/systemOperations.api", () => ({ systemOperationsApi: api }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const backup: SystemTaskSummary = {
  id: "backup-one",
  kind: "PANEL_BACKUP",
  source: "manual",
  status: "SUCCEEDED",
  result: { bytes: 2048, sha256: "a".repeat(64), verified: true },
  errorCode: null,
  createdAt: "2026-12-17T10:00:00Z",
  finishedAt: "2026-12-17T10:01:00Z",
};
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.history.mockImplementation((query: SystemOperationHistoryQuery) =>
    Promise.resolve({
      items: [backup],
      page: query.page ?? 1,
      pageSize: 25,
      total: 40,
      totalPages: 2,
      allowedKinds: ["PANEL_BACKUP", "BACKUP_VERIFY"],
    } satisfies SystemOperationHistory),
  );
  api.backups.mockResolvedValue({
    readiness: {
      ready: true,
      keyReady: true,
      toolSource: "pg_dump",
      maxBytes: 1024,
    },
    storage: {
      usedBytes: 2048,
      limitBytes: null,
      manualCount: 1,
      manualLimit: 5,
      automaticCount: 0,
      automaticLimit: 10,
    },
    items: [backup],
  });
  api.mail.mockResolvedValue({
    ready: true,
    enabled: true,
    credentialsReady: true,
    publicUrlReady: true,
    items: [],
  });
  api.verify.mockResolvedValue({});
  api.create.mockResolvedValue({});
  api.download.mockResolvedValue({});
  api.testMail.mockResolvedValue({});
  api.verifyMail.mockResolvedValue({ verified: true });
});
afterEach(() => {
  cleanup();
  client.clear();
});
function show(
  permissions: string[] = ["backup:read"],
  route = "/admin/operations",
) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <QueryClientProvider client={client}>
        <SystemOperationsWorkspace sessionKey="7:1" permissions={permissions} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
it("keeps read-only backup history available without exposing write actions or SMTP requests", async () => {
  show();
  await screen.findByRole("heading", {
    name: "adminSettings.workspace.operations.kind.PANEL_BACKUP",
  });
  expect(api.mail).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "adminSettings.operations.create" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "adminSettings.operations.verify" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "adminSettings.operations.download" }),
  ).toBeNull();
  expect(
    screen.queryByRole("option", {
      name: "adminSettings.workspace.operations.kind.MAIL_TEST",
    }),
  ).toBeNull();
});
it("sends URL filters and pagination to the server, resetting the page when a filter changes", async () => {
  show(["backup:read"], "/admin/operations?view=backups&status=FAILED&page=2");
  await waitFor(() =>
    expect(api.history).toHaveBeenCalledWith(
      { kind: "PANEL_BACKUP", status: "FAILED", page: 2 },
      expect.any(AbortSignal),
    ),
  );
  fireEvent.change(
    screen.getByRole("combobox", {
      name: "adminSettings.workspace.operations.statusLabel",
    }),
    { target: { value: "SUCCEEDED" } },
  );
  await waitFor(() =>
    expect(api.history).toHaveBeenLastCalledWith(
      { kind: "PANEL_BACKUP", status: "SUCCEEDED", page: 1 },
      expect.any(AbortSignal),
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "common.next" }));
  await waitFor(() =>
    expect(api.history).toHaveBeenLastCalledWith(
      { kind: "PANEL_BACKUP", status: "SUCCEEDED", page: 2 },
      expect.any(AbortSignal),
    ),
  );
});
it("requires a fresh password confirmation before verifying a backup", async () => {
  show(["backup:read", "backup:restore"]);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminSettings.operations.verify",
    }),
  );
  expect(api.verify).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog");
  fireEvent.change(
    within(dialog).getByLabelText(
      "adminSettings.configuration.confirmPassword",
    ),
    { target: { value: "test-confirmation-only" } },
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "common.confirm" }),
  );
  await waitFor(() =>
    expect(api.verify).toHaveBeenCalledWith(
      "backup-one",
      "test-confirmation-only",
    ),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(
    await screen.findByText("adminSettings.operations.queued"),
  ).toBeTruthy();
});
it("never offers archive actions after retention removed the file", async () => {
  api.history.mockResolvedValue({
    items: [{ ...backup, result: { deleted: true } }],
    page: 1,
    pageSize: 25,
    total: 1,
    totalPages: 1,
    allowedKinds: ["PANEL_BACKUP", "BACKUP_VERIFY"],
  });
  show(["backup:read", "backup:restore", "backup:download"]);
  await screen.findByText("adminSettings.operations.removedByRetention");
  expect(
    screen.queryByRole("button", { name: "adminSettings.operations.verify" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "adminSettings.operations.download" }),
  ).toBeNull();
});
it("does not request any operation family without a matching read permission", async () => {
  show(["backup:create", "mail:manage"]);
  expect(screen.getByRole("alert").textContent).toBe(
    "adminSettings.workspace.operations.noAccess",
  );
  expect(api.history).not.toHaveBeenCalled();
  expect(api.backups).not.toHaveBeenCalled();
  expect(api.mail).not.toHaveBeenCalled();
});
it("blocks a forbidden task filter without fetching it and offers a route back to permitted history", async () => {
  show(["mail:read"], "/admin/operations?kind=PANEL_BACKUP&view=backups");
  expect(api.history).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", {
      name: "adminSettings.workspace.operations.showAvailable",
    }),
  );
  await waitFor(() =>
    expect(api.history).toHaveBeenCalledWith(
      { kind: "all", status: "all", page: 1 },
      expect.any(AbortSignal),
    ),
  );
  expect(api.backups).not.toHaveBeenCalled();
});
it("keeps SMTP tests disabled until the existing readiness endpoint confirms availability", async () => {
  api.mail.mockResolvedValue({
    ready: false,
    enabled: false,
    credentialsReady: false,
    publicUrlReady: true,
    items: [],
  });
  show(["mail:read", "mail:manage"], "/admin/operations?view=mail");
  await screen.findByText("adminSettings.operations.mailSetup");
  expect(
    (
      screen.getByRole("button", {
        name: "adminSettings.operations.testMail",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(api.backups).not.toHaveBeenCalled();
});
it("verifies a saved SMTP connection while delivery is disabled without sending or enabling mail", async () => {
  api.mail.mockResolvedValue({
    ready: false,
    enabled: false,
    credentialsReady: true,
    publicUrlReady: true,
    items: [],
  });
  show(["mail:read", "mail:manage"], "/admin/operations?view=mail");
  const button = await screen.findByRole("button", {
    name: "adminSettings.workspace.operations.verifyMail",
  });
  await waitFor(() =>
    expect((button as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(button);
  const dialog = screen.getByRole("dialog");
  fireEvent.change(
    within(dialog).getByLabelText(
      "adminSettings.configuration.confirmPassword",
    ),
    { target: { value: "smtp-connection-test-only" } },
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "common.confirm" }),
  );
  await waitFor(() =>
    expect(api.verifyMail).toHaveBeenCalledWith({
      confirmationPassword: "smtp-connection-test-only",
    }),
  );
  expect(
    await screen.findByText(
      "adminSettings.workspace.operations.connectionVerified",
    ),
  ).toBeTruthy();
  expect(api.testMail).not.toHaveBeenCalled();
  expect(api.create).not.toHaveBeenCalled();
  expect(screen.queryByText("adminSettings.operations.queued")).toBeNull();
});
it("shows a retryable history failure while preserving usable filters", async () => {
  api.history.mockRejectedValue(new Error("Offline"));
  show();
  expect(
    await screen.findByText("adminSettings.workspace.operations.loadFailed"),
  ).toBeTruthy();
  expect(
    screen.getByRole("combobox", {
      name: "adminSettings.workspace.operations.kindLabel",
    }),
  ).toBeTruthy();
  api.history.mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    totalPages: 0,
    allowedKinds: ["PANEL_BACKUP"],
  });
  fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
  expect(
    await screen.findByText("adminSettings.workspace.operations.empty"),
  ).toBeTruthy();
});
