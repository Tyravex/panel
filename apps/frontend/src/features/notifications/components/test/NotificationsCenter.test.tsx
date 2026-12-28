// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import type { useNotifications } from "../../hooks/useNotifications";
import { NotificationsPanel } from "../NotificationsPanel";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const read = vi.fn(),
  all = vi.fn(),
  refresh = vi.fn();
const now = Date.now();
const common = { read: false, createdAt: new Date(now).toISOString() };
let state: ReturnType<typeof useNotifications>;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  useAuthStore.setState({
    user: { id: 7, permissions: ["system:read", "node:read"] } as User,
  });
  state = {
    notifications: [
      {
        ...common,
        id: 1,
        content: "My service alert",
        audience: "PERSONAL",
        category: "SERVICE",
        severity: "error",
      },
      {
        ...common,
        id: 2,
        content:
          "tyravex:system:v1:" +
          JSON.stringify({
            event: "nodeOffline",
            resourceId: "node-1",
            resourceName: "Node One",
            severity: "warning",
          }),
        audience: "ADMIN",
        category: "INFRASTRUCTURE",
        severity: "warning",
        eventKey: "nodeOffline",
        resourceType: "NODE",
        resourceId: "node-1",
        resourceName: "Node One",
      },
      {
        ...common,
        id: 3,
        content: "Hidden mail alert",
        audience: "ADMIN",
        category: "GENERAL",
        severity: "error",
        eventKey: "smtpFailed",
        resourceType: "MAIL",
      },
      {
        ...common,
        id: 4,
        content: "Account message",
        audience: "PERSONAL",
        category: "ACCOUNT",
        severity: "info",
      },
    ],
    loading: false,
    summary: {
      personal: { unread: 2 },
      administrative: {
        unread: 1,
        criticalUnread: 0,
        errorUnread: 0,
        importantUnread: 0,
      },
    },
    summaryStale: false,
    unread: 2,
    error: null,
    connection: "live",
    pendingIds: [],
    markingAll: false,
    markAsReadHandler: read,
    markAsUnreadHandler: vi.fn(),
    markAllAsReadHandler: all,
    refresh,
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuthStore.setState({ user: null });
});
const mount = (audience: "PERSONAL" | "ADMIN" = "PERSONAL") =>
  render(
    <MemoryRouter>
      <NotificationsPanel
        state={state}
        audience={audience}
        headingId="notification-heading"
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );

it("separates personal and administrative events without exposing an unauthorized category", () => {
  const view = mount();
  expect(screen.queryByText("Hidden mail alert")).toBeNull();
  expect(screen.queryByText("Node One")).toBeNull();
  expect(
    screen.queryByRole("group", { name: /center.audienceFilter/ }),
  ).toBeNull();
  view.rerender(
    <MemoryRouter>
      <NotificationsPanel
        state={state}
        audience="ADMIN"
        headingId="notification-heading"
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText("Node One")).toBeTruthy();
  expect(screen.queryByText("My service alert")).toBeNull();
  view.rerender(
    <MemoryRouter>
      <NotificationsPanel
        state={state}
        audience="PERSONAL"
        headingId="notification-heading"
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText("Account message")).toBeTruthy();
  expect(screen.queryByText("Node One")).toBeNull();
});

it("marks only the displayed unread scope as read", () => {
  mount("ADMIN");
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Notifications.markAll" }),
  );
  expect(all).toHaveBeenCalledWith([2]);
});

it("retains severity colors independently from scope and applies category/resource filters", () => {
  mount("ADMIN");
  const filters = screen
    .getByText("Navbar.Notifications.center.filters")
    .closest("details")!;
  filters.open = true;
  fireEvent(filters, new Event("toggle"));
  fireEvent.change(
    screen.getByRole("combobox", {
      name: "Navbar.Notifications.center.categoryFilter",
    }),
    { target: { value: "INFRASTRUCTURE" } },
  );
  expect(screen.queryByText("Account message")).toBeNull();
  const entry = screen.getByText("Node One").closest("li")!;
  expect(entry.querySelector(".text-amber-400")).not.toBeNull();
  fireEvent.change(
    screen.getByRole("combobox", {
      name: "Navbar.Notifications.center.resourceFilter",
    }),
    { target: { value: "SERVICE" } },
  );
  expect(screen.queryByText("Node One")).toBeNull();
});

it("hides cached administrative events immediately after permission removal", () => {
  const view = mount("ADMIN");
  useAuthStore.setState({
    user: { id: 7, permissions: [] } as unknown as User,
  });
  view.rerender(
    <MemoryRouter>
      <NotificationsPanel
        state={state}
        audience="ADMIN"
        headingId="notification-heading"
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Node One")).toBeNull();
  expect(
    screen.queryByRole("button", { name: /center.audience.admin/ }),
  ).toBeNull();
  expect(screen.queryByText("My service alert")).toBeNull();
});

it("identifies recovery and its original incident without rendering event HTML", () => {
  state.notifications = [
    {
      ...common,
      id: 8,
      content:
        "tyravex:system:v1:" +
        JSON.stringify({
          event: "nodeOffline",
          resourceId: "node-1",
          resourceName: "<img src=x>",
          transition: "RECOVERED",
        }),
      audience: "ADMIN",
      category: "INFRASTRUCTURE",
      severity: "success",
      eventKey: "nodeOffline",
      relatedNotificationId: 2,
    },
  ];
  const view = mount("ADMIN");
  expect(
    screen.getByText("Navbar.Notifications.center.recovered.nodeOffline"),
  ).toBeTruthy();
  expect(view.container.querySelector("img")).toBeNull();
  expect(screen.getByText("<img src=x>")).toBeTruthy();
});

it("opens event details without marking it read and keeps read actions in its own menu", async () => {
  mount("ADMIN");
  const entry = screen.getByText("Node One").closest("li")!;
  expect(within(entry).queryByRole("link")).toBeNull();
  fireEvent.click(
    within(entry).getByRole("button", {
      expanded: false,
      name: /system_nodeOffline/,
    }),
  );
  expect(read).not.toHaveBeenCalled();
  expect(within(entry).getByRole("link").getAttribute("href")).toBe(
    "/admin/nodes/node-1",
  );
  fireEvent.click(
    within(entry).getByRole("button", { name: /timeline.actions/ }),
  );
  const menu = await screen.findByRole("menu");
  fireEvent.click(
    within(menu).getByRole("menuitem", {
      name: "Navbar.Notifications.markRead",
    }),
  );
  await waitFor(() => expect(read).toHaveBeenCalledWith(2));
});

it("does not repeat the selected administrative scope on every timeline card", () => {
  mount("ADMIN");
  const entry = screen.getByText("Node One").closest("li")!;
  expect(
    within(entry).queryByText("Navbar.Notifications.center.audience.admin"),
  ).toBeNull();
  expect(
    within(entry).getByText(
      "Navbar.Notifications.center.category.INFRASTRUCTURE",
    ),
  ).toBeTruthy();
});

it("acknowledges the unread occurrence even when the most recent grouped row was already read", () => {
  state.notifications = [
    { ...common, id: 20, content: "Repeated message", read: true },
    {
      ...common,
      id: 21,
      content: "Repeated message",
      createdAt: new Date(now - 1000).toISOString(),
    },
  ];
  mount();
  fireEvent.click(screen.getByRole("button", { name: /timeline.actions/ }));
  fireEvent.click(
    screen.getByRole("menuitem", { name: "Navbar.Notifications.markRead" }),
  );
  expect(read).toHaveBeenCalledWith(21);
});

it("keeps full resource IDs in details and copies only after an explicit action", async () => {
  const id = "cmvhn3t59000030r0r1l4iu3y";
  state.notifications[1].resourceId = id;
  const writeText = vi.fn().mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  try {
    mount("ADMIN");
    const entry = screen.getByText("Node One").closest("li")!;
    expect(within(entry).queryByText(id)).toBeNull();
    fireEvent.click(
      within(entry).getByRole("button", {
        expanded: false,
        name: /system_nodeOffline/,
      }),
    );
    expect(within(entry).getByText(id)).toBeTruthy();
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(
      within(entry).getByRole("button", {
        name: "Navbar.Notifications.timeline.copyId",
      }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(id));
    expect(read).not.toHaveBeenCalled();
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});
