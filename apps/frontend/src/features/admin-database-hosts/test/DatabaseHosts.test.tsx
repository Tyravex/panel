// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminDatabaseHostDetails } from "@shared/types";
import { DatabaseHostsList } from "../components/DatabaseHostsList";
import { DatabaseHostEditor } from "../components/DatabaseHostEditor";
import { DatabaseHostForm } from "../components/DatabaseHostForm";
import { hostEditForm } from "../model/host-form";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  details: vi.fn(),
  save: vi.fn(),
  test: vi.fn(),
  remove: vi.fn(),
  markSaved: vi.fn(),
  unsaved: vi.fn(),
  toast: vi.fn(),
  t: (key: string, values?: Record<string, unknown>) =>
    values?.name ? `${key}: ${values.name}` : key,
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock("../api/adminDatabaseHostsApi", () => ({
  databaseHostsPath: "/admin/database-hosts",
  adminDatabaseHostsApi: mocks,
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: (dirty: boolean) => {
    mocks.unsaved(dirty);
    return { markSaved: mocks.markSaved };
  },
}));
vi.mock("@/shared/ui/toast", () => ({ toast: { success: mocks.toast } }));
vi.mock("@/shared/privacy/ui/PrivateValue", () => ({
  PrivateValue: ({ value }: { value: string }) => <span>{value}</span>,
  PrivateField: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
const host: AdminDatabaseHostDetails = {
  id: "mongo",
  name: "Test MongoDB",
  engine: "mongodb",
  hostname: "127.0.0.1",
  port: 17017,
  tls: false,
  enabled: true,
  maxDatabases: 20,
  databaseCount: 0,
  username: "mongo-admin",
  authDatabase: "admin",
  hasPassword: true,
};
const usedHost = {
  ...host,
  id: "postgres",
  name: "Test PostgreSQL",
  engine: "postgresql",
  port: 15432,
  databaseCount: 2,
  enabled: false,
};
const tree = (children: React.ReactNode) => (
  <MemoryRouter>{children}</MemoryRouter>
);
const input = (key: string) =>
  screen.getByLabelText(`serviceDatabases.${key}`, {
    selector: "input",
  }) as HTMLInputElement;
beforeEach(() => {
  vi.resetAllMocks();
  mocks.list.mockResolvedValue({ state: "ready", hosts: [host, usedHost] });
  mocks.details.mockResolvedValue(host);
  mocks.save.mockResolvedValue({});
  mocks.test.mockResolvedValue({});
});
afterEach(cleanup);
describe("Database host administration", () => {
  it("shows a compact list with separate create/edit links, engine names and filters", async () => {
    render(tree(<DatabaseHostsList />));
    await screen.findByText("Test MongoDB");
    expect(
      screen
        .getByRole("link", { name: "serviceDatabases.addHost" })
        .getAttribute("href"),
    ).toBe("/admin/database-hosts/new");
    expect(
      screen.getByRole("link", { name: "Test MongoDB" }).getAttribute("href"),
    ).toBe("/admin/database-hosts/mongo/edit");
    expect(
      screen.queryByLabelText("serviceDatabases.adminPassword", {
        selector: "input",
      }),
    ).toBeNull();
    expect(
      screen
        .getByRole("button", {
          name: "serviceDatabases.adminHosts.deleteNamed: Test PostgreSQL",
        })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.change(
      screen.getByRole("combobox", { name: "serviceDatabases.engine" }),
      { target: { value: "mongodb" } },
    );
    expect(screen.queryByText("Test PostgreSQL")).toBeNull();
    expect(within(screen.getByRole("table")).getByText("MongoDB")).toBeTruthy();
    fireEvent.change(
      screen.getByRole("combobox", { name: "serviceDatabases.engine" }),
      { target: { value: "" } },
    );
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "serviceDatabases.adminHosts.availability",
      }),
      { target: { value: "disabled" } },
    );
    expect(screen.queryByText("Test MongoDB")).toBeNull();
    expect(screen.getByText("Test PostgreSQL")).toBeTruthy();
  });
  it("keeps pending and failed connection checks on the selected row and prevents duplicate actions", async () => {
    let reject!: (reason: unknown) => void;
    mocks.test.mockImplementation(
      () =>
        new Promise((_, no) => {
          reject = no;
        }),
    );
    render(tree(<DatabaseHostsList />));
    const name = await screen.findByText("Test MongoDB");
    const row = name.closest("tr")!;
    const otherRow = screen.getByText("Test PostgreSQL").closest("tr")!;
    const button = screen.getByRole("button", {
      name: "serviceDatabases.adminHosts.testNamed: Test MongoDB",
    });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(mocks.test).toHaveBeenCalledTimes(1);
    expect(
      within(row).getByText("serviceDatabases.adminHosts.testing"),
    ).toBeTruthy();
    expect(
      within(otherRow).getByText("serviceDatabases.adminHosts.notTested"),
    ).toBeTruthy();
    await act(async () => reject(new Error("secret provider response")));
    expect(
      within(row).getByText("serviceDatabases.adminHosts.failed"),
    ).toBeTruthy();
    expect(screen.queryByText("secret provider response")).toBeNull();
  });
  it("requires confirmation before removing a host", async () => {
    render(tree(<DatabaseHostsList />));
    await screen.findByText("Test MongoDB");
    fireEvent.click(
      screen.getByRole("button", {
        name: "serviceDatabases.adminHosts.deleteNamed: Test MongoDB",
      }),
    );
    expect(mocks.remove).not.toHaveBeenCalled();
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "common.confirm" }),
    );
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("mongo"));
  });
  it("loads administrative metadata but never fills an existing password", async () => {
    render(tree(<DatabaseHostEditor id="mongo" />));
    await waitFor(() =>
      expect(input("adminUsername").value).toBe("mongo-admin"),
    );
    expect(input("authDatabase").value).toBe("admin");
    expect(input("adminPassword").value).toBe("");
    fireEvent.change(input("name"), { target: { value: "Renamed host" } });
    expect(mocks.unsaved).toHaveBeenLastCalledWith(true);
    fireEvent.click(
      screen.getByRole("button", { name: "serviceDatabases.saveHost" }),
    );
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      name: "Renamed host",
      username: "mongo-admin",
      authDatabase: "admin",
    });
    expect(mocks.save.mock.calls[0][0]).not.toHaveProperty("password");
    expect(mocks.markSaved).toHaveBeenCalledTimes(1);
  });
  it("uses engine defaults and shows the authentication database only for MongoDB", () => {
    render(tree(<DatabaseHostEditor />));
    expect(input("adminPassword").required).toBe(true);
    expect(input("port").value).toBe("5432");
    expect(
      screen.queryByLabelText("serviceDatabases.authDatabase", {
        selector: "input",
      }),
    ).toBeNull();
    const select = screen.getByRole("combobox", {
      name: "serviceDatabases.engine",
    });
    fireEvent.change(select, { target: { value: "mongodb" } });
    expect(input("port").value).toBe("27017");
    expect(input("authDatabase").value).toBe("admin");
    fireEvent.change(select, { target: { value: "mariadb" } });
    expect(input("port").value).toBe("3306");
    expect(
      screen.queryByLabelText("serviceDatabases.authDatabase", {
        selector: "input",
      }),
    ).toBeNull();
  });
  it("keeps changes after a failed save and prevents editing or duplicate submits while saving", async () => {
    let reject!: (reason: unknown) => void;
    mocks.save.mockImplementation(
      () =>
        new Promise((_, no) => {
          reject = no;
        }),
    );
    render(tree(<DatabaseHostForm id="mongo" initial={hostEditForm(host)} />));
    fireEvent.change(input("adminPassword"), {
      target: { value: "replacement-test-password" },
    });
    const form = input("adminPassword").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0]).toMatchObject({
      password: "replacement-test-password",
    });
    expect(input("adminPassword").matches(":disabled")).toBe(true);
    await act(async () => reject(new Error("private upstream details")));
    expect(screen.getByRole("alert").textContent).toBe(
      "serviceDatabases.failed",
    );
    expect(screen.queryByText("private upstream details")).toBeNull();
    expect(input("adminPassword").value).toBe("replacement-test-password");
    expect(input("adminPassword").matches(":disabled")).toBe(false);
    expect(mocks.markSaved).not.toHaveBeenCalled();
  });
  it("locks host identity while databases exist, but still allows availability changes", () => {
    render(
      tree(
        <DatabaseHostForm
          id="mongo"
          initial={hostEditForm(host)}
          databaseCount={2}
        />,
      ),
    );
    expect(input("hostname").disabled).toBe(true);
    expect(input("port").disabled).toBe(true);
    expect(
      (
        screen.getByRole("combobox", {
          name: "serviceDatabases.engine",
        }) as HTMLSelectElement
      ).disabled,
    ).toBe(true);
    const toggle = screen.getByRole("switch", {
      name: "serviceDatabases.adminHosts.hostEnabled",
    });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(input("name").disabled).toBe(false);
  });
  it("aborts a metadata request and never renders its late response after leaving", async () => {
    let finish!: (value: AdminDatabaseHostDetails) => void;
    mocks.details.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const page = render(tree(<DatabaseHostEditor id="mongo" />));
    const signal = mocks.details.mock.calls[0][1] as AbortSignal;
    page.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => finish(host));
    expect(screen.queryByDisplayValue("mongo-admin")).toBeNull();
  });
});
