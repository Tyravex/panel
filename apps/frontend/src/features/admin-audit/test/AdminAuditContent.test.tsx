// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminAuditContent } from "../AdminAuditContent";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  exportCsv: vi.fn(),
  retention: vi.fn(),
  saveRetention: vi.fn(),
}));
vi.mock("../api/adminAudit.api", () => ({
  adminAuditApi: {
    list: mocks.list,
    export: mocks.exportCsv,
    retention: mocks.retention,
    saveRetention: mocks.saveRetention,
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
const entry = {
  id: "audit-1",
  actorId: 7,
  actor: { id: 7, username: "Renamed", avatar: null },
  actorSnapshot: { id: 7, username: "Original" },
  targetSnapshot: { name: "Minecraft Test" },
  targetType: "SERVICE",
  targetId: "service-1",
  action: "SERVICE_UPDATED",
  createdAt: "2026-11-26T12:00:00.000Z",
  metadata: { previous: { name: "Before" }, next: { name: "After" } },
};
function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}
const clients: QueryClient[] = [];
function mount(permissions = ["audit:read"], url = "/admin/audit") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <AdminAuditContent permissions={permissions} sessionKey="7:0" />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue({
    items: [entry],
    page: 1,
    pages: 2,
    total: 21,
    limit: 20,
  });
  mocks.retention.mockResolvedValue({ retentionDays: null, updatedAt: null });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  vi.unstubAllGlobals();
});

describe("Admin audit workflow", () => {
  it("does not reuse audit data across accounts or login sessions", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    clients.push(client);
    const content = (sessionKey: string) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AdminAuditContent
            permissions={["audit:read"]}
            sessionKey={sessionKey}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const view = render(content("7:0"));
    await screen.findAllByText("Original");
    mocks.list.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pages: 0,
      limit: 20,
    });
    view.rerender(content("9:1"));
    await screen.findByText("adminAudit.empty");
    expect(screen.queryAllByText("Original")).toHaveLength(0);
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });
  it("restores URL filters and sends them to the API without requiring user management access", async () => {
    mount(
      ["audit:read"],
      "/admin/audit?actorQuery=staff&action=plugin.uninstalled&limit=50",
    );
    await screen.findAllByText("Minecraft Test");
    expect(mocks.list).toHaveBeenCalledWith(
      { actorQuery: "staff", action: "plugin.uninstalled", limit: "50" },
      expect.any(AbortSignal),
    );
    expect(screen.getAllByText("Original").length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Original" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Minecraft Test" })).toBeNull();
    expect(mocks.retention).not.toHaveBeenCalled();
  });
  it("applies searches to URL and API, resets the page and can clear filters", async () => {
    mount(["audit:read"], "/admin/audit?page=2");
    await screen.findAllByText("Minecraft Test");
    fireEvent.change(
      screen.getByPlaceholderText("adminAudit.actorPlaceholder"),
      { target: { value: "admin4" } },
    );
    fireEvent.change(
      screen.getByPlaceholderText("adminAudit.objectPlaceholder"),
      { target: { value: "Minecraft" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "adminAudit.apply" }));
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: "1",
          actorQuery: "admin4",
          targetId: "Minecraft",
        }),
        expect.any(AbortSignal),
      ),
    );
    expect(screen.getByTestId("location").textContent).toContain(
      "actorQuery=admin4",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "adminAudit.clearFilters" }),
    );
    await waitFor(() =>
      expect(mocks.list).toHaveBeenLastCalledWith({}, expect.any(AbortSignal)),
    );
  });
  it("opens an accessible details panel with before/after and closes it", async () => {
    mount(["audit:read", "service:read:any"]);
    await screen.findAllByText("Minecraft Test");
    fireEvent.click(
      screen.getAllByRole("button", { name: "adminAudit.view" })[0],
    );
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Before")).toBeTruthy();
    expect(screen.getByText("After")).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: "Minecraft Test" })[0]
        .getAttribute("href"),
    ).toBe("/admin/services/service-1");
    fireEvent.click(screen.getByRole("button", { name: "common.close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("does not crash on an invalid date pasted into the URL", async () => {
    mocks.list.mockRejectedValue(new Error("INVALID_AUDIT_DATE"));
    mount(["audit:read"], "/admin/audit?to=invalid");
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
  it("keeps failed exports visible without opening another page", async () => {
    mocks.exportCsv.mockRejectedValue(new Error("AUDIT_EXPORT_LIMIT_EXCEEDED"));
    mount();
    await screen.findAllByText("Minecraft Test");
    fireEvent.click(screen.getByRole("button", { name: "adminAudit.export" }));
    expect(await screen.findByText("adminAudit.exportError")).toBeTruthy();
  });
  it("requires explicit confirmation before enabling destructive retention", async () => {
    mocks.saveRetention.mockResolvedValue({
      retentionDays: 30,
      updatedAt: "2026-11-26T12:00:00Z",
    });
    mount(["audit:read", "settings:read", "settings:manage"]);
    await screen.findAllByText("Minecraft Test");
    fireEvent.click(screen.getByText("adminAudit.retention.title"));
    const select = screen.getByLabelText("adminAudit.retention.period");
    await waitFor(() => expect(select.hasAttribute("disabled")).toBe(false));
    fireEvent.change(select, { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(mocks.saveRetention).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "adminAudit.retention.confirm" }),
    );
    await waitFor(() =>
      expect(mocks.saveRetention).toHaveBeenCalledWith(30, null),
    );
  });
  it("cancels unfinished requests when the page is unmounted", async () => {
    mocks.list.mockImplementation(
      (_params: unknown, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    );
    const view = mount();
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(1));
    const signal = mocks.list.mock.calls[0][1] as AbortSignal;
    view.unmount();
    expect(signal.aborted).toBe(true);
  });
});
