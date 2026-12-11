// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { FrontendPluginDefinition } from "../frontend-plugin";
import { PluginSidebarSlots } from "../slots";
const fixture = vi.hoisted(() => ({ plugins: [] as FrontendPluginDefinition[] }));
vi.mock("../../i18n/pluginManagement", () => ({ usePluginManagementTranslation: () => ({t: () => "This plugin view is unavailable."}) }));
vi.mock("../registry", () => ({ getFrontendPlugins: () => fixture.plugins }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); fixture.plugins = []; });
it("contains a failed plugin renderer while preserving other plugins and the host", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function Broken() { throw new Error("Plugin renderer failed"); }
  fixture.plugins = [
    { manifest: {id:"example.broken"}, Sidebar:Broken },
    { manifest: {id:"example.working"}, Sidebar:() => <span>Working extension</span> },
  ] as unknown as FrontendPluginDefinition[];
  render(<><p>Core navigation</p><PluginSidebarSlots staff={false}/></>);
  expect(screen.getByRole("alert").textContent).toContain("unavailable");
  expect(screen.getByText("Working extension")).toBeTruthy();
  expect(screen.getByText("Core navigation")).toBeTruthy();
});
it("renders the host with an empty plugin composition", () => {
  render(<><p>Core navigation</p><PluginSidebarSlots staff={false}/></>);
  expect(screen.getByText("Core navigation")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
