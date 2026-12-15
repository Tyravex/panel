// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PluginDiscoveryCards } from "../PluginDiscoveryCards";
const registry = vi.hoisted(() => ({ plugins: [] as unknown[] }));
vi.mock("../registry", () => ({ getFrontendPlugins: () => registry.plugins }));
vi.mock("../PluginBoundary", () => ({
  PluginBoundary: ({ children }: { children: React.ReactNode }) => children,
}));
afterEach(cleanup);
it("renders only explicitly supplied discovery slots and has no built-in plugin identities", () => {
  registry.plugins = [
    {
      manifest: { id: "example.one" },
      DiscoveryCard: () => <p>Example discovery</p>,
    },
    { manifest: { id: "example.two" } },
  ];
  render(<PluginDiscoveryCards />);
  expect(screen.getByText("Example discovery")).toBeTruthy();
  expect(document.body.textContent).not.toContain("example.two");
});
