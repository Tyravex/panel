// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { useNotificationStore } from "@/features/notifications/model/notifications.store";
import { PanelSwitcher } from "../PanelSwitcher";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      key + (values ? JSON.stringify(values) : ""),
  }),
}));
beforeEach(() => {
  useAuthStore.setState({
    user: { id: 7, permissions: ["node:read"] } as User,
    sessionVersion: 0,
  });
  useNotificationStore.getState().reset("7:0");
  counts(3, 0);
});
afterEach(cleanup);
function counts(errors: number, critical: number) {
  useNotificationStore.setState({
    summary: {
      personal: { unread: 99 },
      administrative: {
        unread: errors + critical + 8,
        errorUnread: errors,
        criticalUnread: critical,
        importantUnread: errors + critical,
      },
    },
    summaryPermissions: "node:read",
    summaryStale: false,
  });
}
function view(props: { isAdmin?: boolean; collapsed?: boolean } = {}) {
  return render(
    <MemoryRouter>
      <PanelSwitcher
        isAdmin={props.isAdmin ?? false}
        collapsed={props.collapsed}
      />
    </MemoryRouter>,
  );
}
it("shows only important administrative records and exposes exact values on keyboard focus", () => {
  view();
  const badge = document.querySelector("[data-administrative-alert-badge]");
  expect(badge?.textContent).toBe("3");
  expect(badge?.className).toContain("text-status-warning");
  const link = screen.getByRole("link", { name: /sidebar.adminPanel/ });
  expect(link.getAttribute("href")).toBe("/admin");
  fireEvent.focus(link);
  expect(screen.getByRole("tooltip").textContent).toContain('"errors":3');
  expect(link.getAttribute("aria-label")).toContain('"count":3');
  const alerts = screen.getByRole("link", {
    name: /^Navbar.Notifications.context.adminBadgeLabel/,
  });
  expect(alerts.getAttribute("href")).toBe(
    "/admin/notifications?status=important&unread=1",
  );
  expect(alerts.querySelector("a,button")).toBeNull();
});
it("uses danger and caps the visual count while keeping exact accessible values in the rail", () => {
  counts(100, 2);
  view({ collapsed: true });
  const badge = document.querySelector("[data-administrative-alert-badge]");
  expect(badge?.textContent).toBe("99+");
  expect(badge?.className).toContain("bg-status-danger");
  expect(badge?.closest("a")?.className).toContain("absolute");
  expect(
    screen
      .getByRole("link", { name: /sidebar.adminPanel/ })
      .getAttribute("aria-label"),
  ).toContain('"count":102');
});
it("does not show a badge for zero, a different account, missing grants or the return switch", () => {
  counts(0, 0);
  const instance = view();
  expect(
    document.querySelector("[data-administrative-alert-badge]"),
  ).toBeNull();
  counts(1, 1);
  instance.rerender(
    <MemoryRouter>
      <PanelSwitcher isAdmin />
    </MemoryRouter>,
  );
  expect(
    document.querySelector("[data-administrative-alert-badge]"),
  ).toBeNull();
  cleanup();
  useNotificationStore.setState({ ownerKey: "8:0" });
  view();
  expect(
    document.querySelector("[data-administrative-alert-badge]"),
  ).toBeNull();
  cleanup();
  useAuthStore.setState({
    user: { ...useAuthStore.getState().user!, permissions: [] },
  });
  view();
  expect(screen.queryByRole("link")).toBeNull();
});
it("keeps the confirmed count during an outage and explains stale or unknown state", () => {
  useNotificationStore.setState({ summaryStale: true });
  view();
  fireEvent.focus(screen.getByRole("link", { name: /sidebar.adminPanel/ }));
  expect(screen.getByRole("tooltip").textContent).toContain("context.stale");
  expect(
    document.querySelector("[data-administrative-alert-badge]")?.textContent,
  ).toBe("3");
  cleanup();
  useNotificationStore.setState({ summary: null });
  view();
  fireEvent.focus(screen.getByRole("link", { name: /sidebar.adminPanel/ }));
  expect(screen.getByRole("tooltip").textContent).toContain("context.waiting");
  expect(
    document.querySelector("[data-administrative-alert-badge]"),
  ).toBeNull();
});

it("keeps the same footer box in both panels and reserves badge space only when needed", () => {
  const viewState = view();
  const boxClass = viewState.container.firstElementChild?.className;
  expect(
    screen.getByRole("link", { name: /sidebar.adminPanel/ }).className,
  ).toContain("pr-12");
  cleanup();
  counts(0, 0);
  const personal = view();
  expect(personal.container.firstElementChild?.className).toBe(boxClass);
  expect(
    screen.getByRole("link", { name: /sidebar.adminPanel/ }).className,
  ).not.toContain("pr-12");
  cleanup();
  const administrative = view({ isAdmin: true });
  expect(administrative.container.firstElementChild?.className).toBe(boxClass);
  expect(
    screen.getByRole("link", { name: /sidebar.userPanel/ }).className,
  ).not.toContain("pr-12");
});
