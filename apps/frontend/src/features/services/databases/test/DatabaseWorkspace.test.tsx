// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type {
  ServiceDatabaseOverview,
  ServiceDatabaseSummary,
  DatabaseBackupSummary,
} from "@shared/types";
import { DatabaseCatalog } from "../components/DatabaseCatalog";
import { DatabaseDetailShell } from "../components/DatabaseDetailShell";
import { RestoreBackup } from "../components/backups/RestoreBackup";
import { CloneBackup } from "../components/backups/CloneBackup";
import { DatabaseBackupPanel } from "../components/DatabaseBackupPanel";
import { serviceDatabaseErrorKey } from "../database-error";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  t: (key: string) => key,
}));
vi.mock("@/shared/api/client", () => ({
  api: {
    get: mocks.get,
    post: mocks.post,
    patch: mocks.patch,
    defaults: { baseURL: "/api" },
  },
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock("@/shared/privacy/ui/PrivateValue", () => ({
  PrivateValue: ({ value }: { value: string }) => <span>{value}</span>,
}));
vi.mock("@/shared/ui/dialog/useConfirmation", () => ({
  useConfirmation: () => ({
    confirm: vi.fn().mockResolvedValue(false),
    confirmationDialog: null,
  }),
}));

const database = {
  id: "database",
  serviceId: "service",
  hostId: "host",
  createdAt: "2026-12-21T10:00:00Z",
  name: "Player data",
  databaseName: "txd_test",
  engine: "postgresql",
  hostname: "db.example.test",
  port: 5432,
  status: "ACTIVE",
  users: [],
} as ServiceDatabaseSummary;
const backup = {
  id: "backup",
  engine: "postgresql",
  origin: "manual",
  format: "pg-custom",
  bytes: "15",
  sha256: "digest",
  createdAt: "2026-12-21T10:00:00Z",
} as DatabaseBackupSummary;
const base = "/services/service/databases/database/workspace";
const action = async (run: () => Promise<unknown>) => {
  await run();
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.post.mockResolvedValue({ data: {} });
  mocks.get.mockResolvedValue({
    data: {
      state: "ready",
      backups: [],
      operations: [],
      schedule: null,
      limits: {
        manualLimit: 5,
        automaticLimit: 7,
        usedBytes: "0",
        maxBytes: 1048576,
      },
      capabilities: { backup: true, restore: true, browse: true },
    },
  });
});
afterEach(cleanup);

describe("Database workspace navigation and mutation boundaries", () => {
  it("filters the catalog and links to a separate database detail page", () => {
    const view = {
      state: "ready",
      diskQuotaEnforced: false,
      policy: {
        databaseLimit: 5,
        userLimit: 5,
        allowedEngines: ["postgresql"],
      },
      hosts: [],
      databases: [
        database,
        { ...database, id: "other", name: "Archive", engine: "mysql" },
      ],
    } as ServiceDatabaseOverview;
    render(
      <MemoryRouter>
        <DatabaseCatalog
          view={view}
          base="/services/service/databases"
          busy={false}
          manage={false}
          admin={false}
          action={action}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("link", { name: "Player data" }).getAttribute("href"),
    ).toBe("/services/service/databases/database");
    fireEvent.change(
      screen.getByLabelText("serviceDatabases.workspace.search"),
      { target: { value: "Archive" } },
    );
    expect(screen.queryByRole("link", { name: "Player data" })).toBeNull();
    expect(screen.getByRole("link", { name: "Archive" })).toBeTruthy();
  });
  it("locks data and backup tabs for a database viewer", () => {
    render(
      <MemoryRouter>
        <DatabaseDetailShell
          database={database}
          base="/services/service/databases"
          permissions={["service:databases:view"]}
          admin={false}
          onTabChange={() => {}}
        >
          Accounts
        </DatabaseDetailShell>
      </MemoryRouter>,
    );
    expect(
      (
        screen.getByRole("button", {
          name: "serviceDatabases.workspace.tabs.data",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "serviceDatabases.workspace.tabs.backups",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.post).not.toHaveBeenCalled();
  });
  it("requires exact database name and an explicit stopped-writes acknowledgement for overwrite", async () => {
    render(
      <RestoreBackup
        backup={backup}
        base={base}
        name="txd_test"
        userId="user"
        action={action}
        busy={false}
      />,
    );
    const button = screen.getByRole("button", {
      name: "serviceDatabases.workspace.restore",
    }) as HTMLButtonElement;
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "txd_test" },
    });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(base + "/operations/RESTORE", {
        userId: "user",
        backupId: "backup",
        confirmation: "txd_test",
      }),
    );
  });
  it("uses CLONE for the recommended new-database restore and never submits overwrite confirmation", async () => {
    render(
      <CloneBackup
        backup={backup}
        base={base}
        userId="user"
        action={action}
        busy={false}
      />,
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Restored copy" },
    });
    fireEvent.submit(screen.getByRole("button").closest("form")!);
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith(base + "/operations/CLONE", {
        userId: "user",
        backupId: "backup",
        name: "Restored copy",
      }),
    );
  });
  it("uploads an archive for review without importing or restoring it", async () => {
    const page = render(
      <MemoryRouter>
        <DatabaseBackupPanel
          base={base}
          name="txd_test"
          userId="user"
          accountAdmin={true}
          can={(key) => key === "import"}
          admin={false}
        />
      </MemoryRouter>,
    );
    await screen.findByRole("button", {
      name: "serviceDatabases.workspace.upload",
    });
    const input = page.container.querySelector('input[type="file"]')!;
    fireEvent.change(input, {
      target: { files: [new File(["PGDMP"], "database.dump")] },
    });
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post.mock.calls[0][0]).toBe(base + "/upload");
    expect(mocks.post.mock.calls[0][1]).toBeInstanceOf(FormData);
  });
  it("maps only explicit public error codes", () => {
    expect(
      serviceDatabaseErrorKey({
        isAxiosError: true,
        response: { data: { message: "DATABASE_TOOL_UNAVAILABLE" } },
      }),
    ).toBe("serviceDatabases.workspace.errors.DATABASE_TOOL_UNAVAILABLE");
    expect(
      serviceDatabaseErrorKey({
        isAxiosError: true,
        response: { data: { message: "untrusted.translation.key" } },
      }),
    ).toBe("serviceDatabases.failed");
  });
});
