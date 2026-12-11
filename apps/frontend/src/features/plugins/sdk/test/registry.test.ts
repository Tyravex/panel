import { afterEach, expect, it, vi } from "vitest";
import type { FrontendPluginDefinition } from "../frontend-plugin";
const fixture = vi.hoisted(() => ({plugins:[] as FrontendPluginDefinition[]}));
vi.mock("@/plugins/generated", () => ({frontendPlugins:fixture.plugins}));
vi.mock("@/shared/config/panel-build", () => ({PANEL_BUILD:{version:"1.0.0"}}));
import { getFrontendPlugins, getBundledFrontendPlugin } from "../registry";
afterEach(() => {fixture.plugins.length=0;});
it("omits incompatible UI while keeping bundled identity for safe lifecycle controls", () => {
  const plugin = (id:string, pluginApiVersion:number, minimumPanelVersion:string) => ({manifest:{id,compatibility:{pluginApiVersion,minimumPanelVersion}}}) as FrontendPluginDefinition;
  fixture.plugins.push(plugin("example.compatible",1,"1.0.0"),plugin("example.new-api",2,"0.0.0"),plugin("example.new-panel",1,"2.0.0"));
  expect(getFrontendPlugins().map(entry=>entry.manifest.id)).toEqual(["example.compatible"]);
  expect(getBundledFrontendPlugin("example.new-panel")?.manifest.id).toBe("example.new-panel");
});
