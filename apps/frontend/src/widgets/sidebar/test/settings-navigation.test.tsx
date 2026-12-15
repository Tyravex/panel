// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { adminSections } from "../config/navigation";
import { SidebarNavItem } from "../components/SidebarNavItem";
import { matchesPermissions } from "@/shared/lib/permissions/matchesPermissions";
import { diagnosticsSettingsPath } from "@/features/admin-settings/config/settingsNavigation";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const items = adminSections.find((section) => section.id === "system")!.items;
it("keeps updates last in the System section, after audit", () => {
  expect(items.map((item) => item.path)).toEqual([
    "/admin/settings",
    diagnosticsSettingsPath,
    "/admin/audit",
    "/admin/updates",
  ]);
  const settings = items[0];
  expect(settings.permissionMatch).toBe("any");
  expect(
    matchesPermissions(
      ["backup:read"],
      settings.permission!,
      settings.permissionMatch,
    ),
  ).toBe(true);
  expect(
    matchesPermissions(
      ["plugin:read"],
      settings.permission!,
      settings.permissionMatch,
    ),
  ).toBe(false);
});
it.each([
  [diagnosticsSettingsPath, "navigation.diagnostics"],
  ["/admin/settings/users/default-role", "navigation.settings"],
])("highlights only the correct settings shortcut at %s", (path, label) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      {items.map((item) => (
        <SidebarNavItem key={item.path} item={item} />
      ))}
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("link", { name: label }).getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page"),
  ).toHaveLength(1);
});
