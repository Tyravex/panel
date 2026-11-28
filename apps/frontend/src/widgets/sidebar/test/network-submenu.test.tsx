// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Link } from "react-router-dom";
import { adminSections } from "../config/navigation";
import { SidebarNavItem } from "../components/SidebarNavItem";
import { filterSidebarItems } from "../lib/filterSidebarItems";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const network = adminSections
  .find((section) => section.id === "infrastructure")!
  .items.find((item) => item.label === "Network")!;
const fullUser = {
  roles: ["Owner"],
  permissions: ["node:read", "network:read", "domain:read"],
};
function menu(path: string, onNavigate = vi.fn()) {
  const item = filterSidebarItems([network], fullUser)[0];
  render(
    <MemoryRouter initialEntries={[path]}>
      <SidebarNavItem item={item} onNavigate={onNavigate} />
      <Link to="/admin/network/ports">External ports link</Link>
    </MemoryRouter>,
  );
  return onNavigate;
}
it("expands a submenu without navigating or closing the mobile sidebar", () => {
  const navigate = menu("/admin");
  const toggle = screen.getByRole("button", { name: "sidebar.toggleGroup" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(
    screen.queryByRole("link", { name: "network.admin.tabs.addresses" }),
  ).toBeNull();
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(
    screen
      .getByRole("link", { name: "network.admin.tabs.addresses" })
      .getAttribute("href"),
  ).toBe("/admin/network/addresses");
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("link", { name: "network.admin.tabs.addresses" }),
  );
  expect(navigate).toHaveBeenCalledOnce();
});
it("opens the active group and marks only the current child", () => {
  menu("/admin/network/ports");
  expect(
    screen
      .getByRole("button", { name: "sidebar.toggleGroup" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
  expect(
    screen
      .getByRole("link", { name: "network.admin.tabs.ports" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen
      .getByRole("link", { name: "network.admin.tabs.overview" })
      .getAttribute("aria-current"),
  ).toBeNull();
});
it("allows manual collapse and opens again when entering a different child", () => {
  menu("/admin/network/addresses");
  fireEvent.click(screen.getByRole("button", { name: "sidebar.toggleGroup" }));
  expect(
    screen.queryByRole("link", { name: "network.admin.tabs.ports" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "External ports link" }));
  expect(
    screen
      .getByRole("link", { name: "network.admin.tabs.ports" })
      .getAttribute("aria-current"),
  ).toBe("page");
});
it("filters every child by its own permissions", () => {
  const domainOnly = filterSidebarItems([network], {
    permissions: ["domain:read"],
  });
  expect(domainOnly[0].children?.map((item) => item.path)).toEqual([
    "/admin/network/domains",
    "/admin/network/overview",
  ]);
  const networkOnly = filterSidebarItems([network], {
    permissions: ["network:read"],
  });
  expect(networkOnly[0].children?.map((item) => item.path)).toEqual([
    "/admin/network/overview",
  ]);
  expect(filterSidebarItems([network], { permissions: [] })).toEqual([]);
});
it("opens Addresses and expands the group when its name is clicked", () => {
  const navigate = menu("/admin");
  const parent = screen.getByRole("link", { name: "navigation.network" });
  expect(parent.getAttribute("href")).toBe("/admin/network/addresses");
  fireEvent.click(parent);
  expect(
    screen
      .getByRole("link", { name: "network.admin.tabs.addresses" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen
      .getByRole("button", { name: "sidebar.toggleGroup" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
  expect(navigate).toHaveBeenCalledOnce();
});
it("routes domain-only staff directly to their permitted domain page", () => {
  const item = filterSidebarItems([network], {
    permissions: ["domain:read"],
  })[0];
  render(
    <MemoryRouter initialEntries={["/admin"]}>
      <SidebarNavItem item={item} />
    </MemoryRouter>,
  );
  expect(
    screen
      .getByRole("link", { name: "navigation.network" })
      .getAttribute("href"),
  ).toBe("/admin/network/domains");
});
