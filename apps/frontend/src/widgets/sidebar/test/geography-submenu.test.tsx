// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { adminSections } from "../config/navigation";
import { SidebarNavItem } from "../components/SidebarNavItem";
import { filterSidebarItems } from "../lib/filterSidebarItems";
import { useSidebarSections } from "../hooks/useSidebarSections";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const infrastructure = adminSections.find(
  (section) => section.id === "infrastructure",
)!;
const geography = infrastructure.items.find(
  (item) => item.label === "Regions & Locations",
)!;
function Location() {
  return <output>{useLocation().pathname}</output>;
}
function menu(
  permissions = ["location:manage", "region:manage"],
  path = "/admin",
) {
  const item = filterSidebarItems([geography], { permissions })[0];
  render(
    <MemoryRouter initialEntries={[path]}>
      <SidebarNavItem item={item} />
      <Location />
    </MemoryRouter>,
  );
}
it("opens Locations by clicking the group name and keeps Regions available below it", () => {
  menu();
  fireEvent.click(
    screen.getByRole("link", { name: "navigation.regionsandlocations" }),
  );
  expect(screen.getByRole("status").textContent).toBe("/admin/locations");
  expect(
    screen
      .getByRole("link", { name: "navigation.locations" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen
      .getByRole("link", { name: "navigation.regions" })
      .getAttribute("href"),
  ).toBe("/admin/regions");
});
it("uses a separate arrow to expand without navigating", () => {
  menu();
  fireEvent.click(screen.getByRole("button", { name: "sidebar.toggleGroup" }));
  expect(screen.getByRole("status").textContent).toBe("/admin");
  expect(
    screen.getByRole("link", { name: "navigation.locations" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "sidebar.toggleGroup" }));
  expect(
    screen.queryByRole("link", { name: "navigation.locations" }),
  ).toBeNull();
});
it("opens Regions for staff who cannot manage Locations", () => {
  menu(["region:manage"]);
  fireEvent.click(
    screen.getByRole("link", { name: "navigation.regionsandlocations" }),
  );
  expect(screen.getByRole("status").textContent).toBe("/admin/regions");
  expect(
    screen.queryByRole("link", { name: "navigation.locations" }),
  ).toBeNull();
});
function Section() {
  const { expanded, toggle } = useSidebarSections([infrastructure]);
  return (
    <>
      <button
        type="button"
        aria-expanded={expanded.infrastructure}
        onClick={() => toggle("infrastructure")}
      >
        Infrastructure
      </button>
      {expanded.infrastructure && <SidebarNavItem item={geography} />}
    </>
  );
}
it("opens Infrastructure for an active nested Region link and permits manual collapse", () => {
  render(
    <MemoryRouter initialEntries={["/admin/regions"]}>
      <Section />
    </MemoryRouter>,
  );
  expect(
    screen
      .getByRole("link", { name: "navigation.regions" })
      .getAttribute("aria-current"),
  ).toBe("page");
  fireEvent.click(screen.getByRole("button", { name: "Infrastructure" }));
  expect(screen.queryByRole("link", { name: "navigation.regions" })).toBeNull();
});
