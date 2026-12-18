// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { useNotifications } from "@/features/notifications/hooks/useNotifications";
import { NotificationsDropdown } from "../NotificationsDropdown";

const mocks = vi.hoisted(() => ({
  hook: vi.fn(),
  read: vi.fn(),
  all: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/features/notifications/hooks/useNotifications", () => ({
  useNotifications: mocks.hook,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
    i18n: { resolvedLanguage: "pl" },
  }),
}));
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
  state = {
    notifications: [
      {
        id: 1,
        content: "Unread message",
        read: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 2,
        content: "Read message",
        read: true,
        createdAt: new Date().toISOString(),
      },
    ],
    loading: false,
    summary: { personal: { unread: 1 }, administrative: null },
    summaryStale: false,
    unread: 1,
    error: null,
    connection: "live",
    pendingIds: [],
    markingAll: false,
    markAsReadHandler: mocks.read,
    markAsUnreadHandler: vi.fn(),
    markAllAsReadHandler: mocks.all,
    refresh: mocks.refresh,
  };
  mocks.hook.mockImplementation(() => state);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const mount = () =>
  render(
    <MemoryRouter>
      <NotificationsDropdown />
    </MemoryRouter>,
  );
const open = () =>
  fireEvent.click(
    screen.getByRole("button", { name: /Navbar.Notifications.trigger/ }),
  );

it("opens an accessible panel without marking messages read and restores focus on Escape", () => {
  mount();
  const trigger = screen.getByRole("button", {
    name: "Navbar.Notifications.trigger:1",
  });
  open();
  expect(
    screen.getByRole("dialog", { name: "Navbar.Notifications.title" }),
  ).toBeTruthy();
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(mocks.read).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
it("filters unread messages and exposes explicit read and bulk actions", () => {
  mount();
  open();
  fireEvent.click(
    screen.getByRole("button", { name: /Navbar.Notifications.unread/ }),
  );
  expect(screen.getByText("Unread message")).toBeTruthy();
  expect(screen.queryByText("Read message")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Navbar.Notifications.timeline.actions/,
    }),
  );
  fireEvent.click(
    screen.getByRole("menuitem", { name: "Navbar.Notifications.markRead" }),
  );
  expect(mocks.read).toHaveBeenCalledWith(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Notifications.markAll" }),
  );
  expect(mocks.all).toHaveBeenCalledOnce();
});
it("shows 99+ for a large unread count", () => {
  state.unread = 101;
  state.notifications = Array.from({ length: 101 }, (_, index) => ({
    id: index + 1,
    read: false,
    content: "Message",
    createdAt: new Date().toISOString(),
  }));
  mount();
  expect(screen.getByText("99+")).toBeTruthy();
});
it("provides a retry for loading errors instead of showing a misleading empty inbox", () => {
  state.notifications = [];
  state.error = "load";
  mount();
  open();
  expect(screen.getByRole("alert").textContent).toContain(
    "Navbar.Notifications.loadError",
  );
  expect(screen.queryByText("Navbar.Notifications.noNotifications")).toBeNull();
  mocks.refresh.mockClear();
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Notifications.retry" }),
  );
  expect(mocks.refresh).toHaveBeenCalledOnce();
});
it("closes on an outside click and renders notification text without HTML", () => {
  state.notifications = [
    {
      id: 1,
      read: false,
      content: "<img src=x onerror=alert(1)>",
      createdAt: new Date().toISOString(),
    },
  ];
  const view = mount();
  open();
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
  expect(view.container.querySelector("img")).toBeNull();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("shows loading and empty unread states separately", () => {
  state.loading = true;
  state.notifications = [];
  const view = mount();
  open();
  expect(screen.getByRole("status").textContent).toContain(
    "Navbar.Notifications.loading",
  );
  state = { ...state, loading: false };
  view.rerender(
    <MemoryRouter>
      <NotificationsDropdown />
    </MemoryRouter>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Navbar.Notifications.unread" }),
  );
  expect(
    screen.getAllByText("Navbar.Notifications.caughtUp").length,
  ).toBeGreaterThan(0);
  expect(
    screen.getByText("Navbar.Notifications.caughtUpDescription"),
  ).toBeTruthy();
});
