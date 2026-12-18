// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LayoutDashboard } from "lucide-react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { NavigationItem } from "../NavigationItem";

afterEach(cleanup);

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

it("keeps excluded descendants inactive without excluding similarly named routes", () => {
  for (const [path, active] of [
    ["/settings/notifications", false],
    ["/settings/notifications/history", false],
    ["/settings/notifications-extra", true],
  ] as const) {
    const view = render(
      <MemoryRouter initialEntries={[path]}>
        <NavigationItem
          label="Settings"
          icon={LayoutDashboard}
          to="/settings"
          excludeActivePaths={["/settings/notifications"]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link").getAttribute("aria-current")).toBe(
      active ? "page" : "false",
    );
    view.unmount();
  }
});

it.each([false, true])(
  "keeps disabled items noninteractive in icon-only mode %s",
  (iconOnly) => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <NavigationItem
          label="Unavailable"
          icon={LayoutDashboard}
          to="/unavailable"
          disabled
          iconOnly={iconOnly}
          onNavigate={onNavigate}
          disabledHint="Coming later"
          disabledBadge="Soon"
        />
        <CurrentPath />
      </MemoryRouter>,
    );
    const item = screen.getByRole("link");
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.getAttribute("href")).toBeNull();
    fireEvent.click(item);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("/dashboard");
  },
);

it("navigates with a separate noninteractive badge and calls the mobile dismissal handler", () => {
  const onNavigate = vi.fn();
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <NavigationItem
        label="Tickets"
        icon={LayoutDashboard}
        to="/support"
        onNavigate={onNavigate}
        badge={<span aria-label="Unread tickets">3</span>}
      />
      <CurrentPath />
    </MemoryRouter>,
  );
  const link = screen.getByRole("link");
  expect(link.querySelector("a,button")).toBeNull();
  fireEvent.click(link);
  expect(onNavigate).toHaveBeenCalledOnce();
  expect(screen.getByRole("status").textContent).toBe("/support");
  expect(link.getAttribute("aria-current")).toBe("page");
});
