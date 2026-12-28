// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
import { ServiceBackups } from "../../components/ServiceBackups";
import { workspaceCommand } from "@/entities/service/api/workspace.api";

const state = vi.hoisted(() => ({ writable: true }));
vi.mock("@/entities/service/api/workspace.api", () => ({
  workspaceCommand: vi.fn(),
  downloadBackup: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ user: { id: 1 } }),
}));
vi.mock("../../../access/ServiceAccessContext", () => ({
  useServicePermission: (key: string) =>
    state.writable || key === "service:backups:view",
}));

const listing = {
  backups: [],
  limit: 5,
  storage: {
    defaultProvider: "archive",
    availableProviders: ["archive", "restic"],
    logicalBytes: 10000000,
    storedBytes: 5000000,
    repositoryBytes: 5000000,
    exportBytes: 0,
    measuredAt: "2026-12-20T12:00:00Z",
  },
};
const clients: QueryClient[] = [];
beforeEach(() => {
  state.writable = true;
  vi.mocked(workspaceCommand).mockImplementation(async (_id, operation) =>
    operation === "backup.list" ? listing : { verified: true },
  );
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  vi.clearAllMocks();
});
function renderBackups() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ServiceBackups serviceId="service-a" running={false} />
    </QueryClientProvider>,
  );
}
describe("Backup storage controls", () => {
  it("sends the selected provider without paths or credentials", async () => {
    renderBackups();
    const select = await screen.findByRole("combobox");
    fireEvent.change(select, { target: { value: "restic" } });
    fireEvent.click(screen.getByText("services.live.createBackup"));
    await waitFor(() =>
      expect(workspaceCommand).toHaveBeenCalledWith(
        "service-a",
        "backup.create",
        { backupProvider: "restic" },
      ),
    );
    expect(
      screen.getByText("services.live.backupStorage.physical"),
    ).toBeTruthy();
  });
  it("does not grant creation or pruning to a backup viewer", async () => {
    state.writable = false;
    renderBackups();
    await screen.findByRole("combobox");
    expect(
      (
        screen.getByRole("button", {
          name: "services.live.createBackup",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "services.live.backupStorage.prune",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("verifies data and shows the completed result", async () => {
    renderBackups();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "services.live.backupStorage.check",
      }),
    );
    await screen.findByText("services.live.backupStorage.verified");
    expect(workspaceCommand).toHaveBeenCalledWith("service-a", "backup.check");
  });
  it("does not report success when the agent did not verify the repository", async () => {
    vi.mocked(workspaceCommand).mockImplementation(async (_id, operation) =>
      operation === "backup.list" ? listing : { verified: false },
    );
    renderBackups();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "services.live.backupStorage.check",
      }),
    );
    await screen.findByRole("alert");
    expect(
      screen.queryByText("services.live.backupStorage.verified"),
    ).toBeNull();
  });
  it("allows retrying interrupted deletion while blocking download and restore", async () => {
    vi.mocked(workspaceCommand).mockResolvedValue({
      ...listing,
      backups: [
        {
          id: "pending-copy",
          createdAt: "2026-12-20T12:00:00Z",
          bytes: 42,
          sha256: "a".repeat(64),
          files: 1,
          skipped: 0,
          pendingDeletion: true,
        },
      ],
    });
    renderBackups();
    await screen.findByText("services.live.backupStorage.pendingDeletion");
    expect(
      (
        screen.getByRole("button", {
          name: "services.live.download",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "services.live.restore",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "services.live.remove",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});
