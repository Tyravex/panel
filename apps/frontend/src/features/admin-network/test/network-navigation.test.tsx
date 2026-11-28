// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { LegacyDomainsRedirect } from "../components/LegacyDomainsRedirect";
import {
  canManageNodeNetwork,
  canReadNodeNetwork,
  networkPath,
} from "../config/networkNavigation";
import { adminSections } from "@/widgets/sidebar/config/navigation";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
function Location() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}
it("keeps old domain links and their provider/node selection working", () => {
  render(
    <MemoryRouter initialEntries={["/admin/domains?tab=providers&nodeId=node"]}>
      <Routes>
        <Route path="/admin/domains" element={<LegacyDomainsRedirect />} />
        <Route path="/admin/network/domains" element={<Location />} />
      </Routes>
    </MemoryRouter>,
  );
  const location = screen.getByRole("status").textContent ?? "";
  expect(location).toContain("/admin/network/domains");
  expect(location).toContain("section=providers");
  expect(location).toContain("nodeId=node");
  expect(location).not.toContain("tab=");
});
it("uses a single infrastructure entry for all network routes", () => {
  const items = adminSections.find(
    (section) => section.id === "infrastructure",
  )!.items;
  expect(items.find((item) => item.label === "Network")?.path).toBe(
    "/admin/network/addresses",
  );
  expect(items.some((item) => item.path === "/admin/domains")).toBe(false);
  expect(networkPath("ports")).toBe("/admin/network/ports");
});
it("requires both node and network permissions and separates view from edit", () => {
  expect(canReadNodeNetwork(["network:read"])).toBe(false);
  expect(canReadNodeNetwork(["node:read", "network:read"])).toBe(true);
  expect(
    canManageNodeNetwork(["node:read", "network:read", "node:manage"]),
  ).toBe(false);
  expect(
    canManageNodeNetwork([
      "node:read",
      "network:read",
      "node:manage",
      "network:manage",
    ]),
  ).toBe(true);
});
