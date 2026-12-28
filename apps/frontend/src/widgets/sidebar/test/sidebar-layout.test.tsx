// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Link, MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { Sidebar } from "../Sidebar";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, values?: { name?: string }) => values?.name ? `${key}: ${values.name}` : key }),
}));
vi.mock("@/shared/branding/branding", () => ({
  usePanelBranding: () => ({ panelName: "Tyravex", shortName: "Tyravex", logoUrl: null }),
}));
vi.mock("@/shared/ui/brand/BrandMark", () => ({ BrandMark: () => <span /> }));
vi.mock("../components/FavoriteServices", () => ({ FavoriteServices: () => <p>Favorites</p> }));
vi.mock("@/features/plugins/sdk/slots", () => ({
  PluginSidebarSlots: () => <Link to="/admin/plugin-test">Plugin shortcut</Link>,
}));
vi.mock("@/features/plugins/sdk/registry", () => ({ getFrontendPlugins: () => [] }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) => select({ user: {
    id: 582, roles: [], permissions: ["user:read", "region:manage", "location:manage", "node:read", "domain:read", "network:read"],
  } }),
}));
afterEach(() => { cleanup(); localStorage.clear(); });
function CurrentPath() {
  const navigate = useNavigate();
  return <><output>{useLocation().pathname}</output><button onClick={() => navigate(-1)}>Go back</button></>;
}
function menu(path = "/admin", mobile = false) {
  render(<MemoryRouter initialEntries={[path]}>
    <Sidebar mobile={mobile} />
    <Link to="/profile">Go to profile</Link>
    <Link to="/admin/network/domains">Go to domains</Link>
    <Link to="/admin">Go to overview</Link>
    <CurrentPath />
  </MemoryRouter>);
}
const toggle = (id: string) => screen.getByRole("button", { name: `sidebar.sections.${id}` });

it("keeps Account folded in administration and opens it only on account routes or by choice", () => {
  menu();
  expect(toggle("account").getAttribute("aria-expanded")).toBe("false");
  expect(toggle("management").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(toggle("account"));
  expect(toggle("management").getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(screen.getByRole("link", { name: "Go to domains" }));
  expect(toggle("account").getAttribute("aria-expanded")).toBe("false");
  expect(toggle("infrastructure").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Go back" }));
  expect(toggle("account").getAttribute("aria-expanded")).toBe("false");
  expect(toggle("management").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getByRole("link", { name: "Go to profile" }));
  expect(toggle("account").getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("link", { name: "profile.workspace.account" }).getAttribute("aria-current")).toBe("page");
  fireEvent.click(screen.getByRole("link", { name: "Go to overview" }));
  expect(toggle("account").getAttribute("aria-expanded")).toBe("false");
});

it("opens one sibling submenu and restores the active branch after navigation", () => {
  menu("/admin/network/domains");
  const geography = "sidebar.toggleGroup: navigation.regionsandlocations";
  const network = "sidebar.toggleGroup: navigation.network";
  expect(screen.getByRole("button", { name: network }).getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: geography }));
  expect(screen.getByRole("button", { name: network }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("link", { name: "navigation.locations" })).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "navigation.locations" }));
  expect(screen.getByRole("status").textContent).toBe("/admin/locations");
  fireEvent.click(screen.getByRole("link", { name: "Go to domains" }));
  expect(screen.getByRole("button", { name: geography }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("button", { name: network }).getAttribute("aria-expanded")).toBe("true");
});

it("keeps filtered navigation and plugin links usable from the icon rail", async () => {
  menu();
  fireEvent.click(screen.getByRole("button", { name: "sidebar.collapse" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "sidebar.expand" }));
  expect(localStorage.getItem("tyravex.sidebar.collapsed:582")).toBe("1");
  fireEvent.click(toggle("infrastructure"));
  expect(screen.getByRole("link", { name: "navigation.nodes" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "navigation.services" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "sidebar.toggleGroup: navigation.network" }));
  fireEvent.click(screen.getByRole("link", { name: "network.admin.tabs.domains" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "navigation.nodes" })).toBeNull());
  expect(screen.getByRole("status").textContent).toBe("/admin/network/domains");
  fireEvent.click(screen.getByRole("button", { name: "sidebar.extensionLinks" }));
  fireEvent.click(screen.getByRole("link", { name: "Plugin shortcut" }));
  expect(screen.getByRole("status").textContent).toBe("/admin/plugin-test");
  fireEvent.click(screen.getByRole("button", { name: "sidebar.expand" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "sidebar.collapse" }));
  expect(toggle("account")).toBeTruthy();
  expect(localStorage.getItem("tyravex.sidebar.collapsed:582")).toBe("0");
});

it("always renders full mobile navigation even with a collapsed desktop preference", () => {
  localStorage.setItem("tyravex.sidebar.collapsed:582", "1");
  menu("/profile", true);
  expect(screen.queryByRole("button", { name: "sidebar.expand" })).toBeNull();
  expect(screen.queryByRole("button", { name: "sidebar.collapse" })).toBeNull();
  expect(screen.getByRole("link", { name: "profile.workspace.sshKeys" })).toBeTruthy();
});
