// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { LegacyPanelUpdatesRedirect } from "../LegacyPanelUpdatesRedirect";
import { updateSidebarItems } from "@/widgets/sidebar/config/updateNavigation";
import { updateViews, updateViewPath } from "../config/navigation";
afterEach(cleanup);
function Destination() {
  const location = useLocation();
  return (
    <output>
      {location.pathname}
      {location.search}
    </output>
  );
}
it.each(["history", "settings", "advanced"])(
  "preserves old %s bookmarks and the deployment ID",
  (tab) => {
    const id = "a4deec42-bfbb-4a00-9e03-abcd12340000";
    render(
      <MemoryRouter initialEntries={[`/old?tab=${tab}&operation=${id}`]}>
        <Routes>
          <Route path="/old" element={<LegacyPanelUpdatesRedirect />} />
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      screen.getByText(`/admin/updates/${tab}?operation=${id}`),
    ).toBeTruthy();
  },
);
it("keeps malformed legacy operation parameters out of the new route", () => {
  render(
    <MemoryRouter initialEntries={["/old?tab=other&operation=invalid"]}>
      <Routes>
        <Route path="/old" element={<LegacyPanelUpdatesRedirect />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText("/admin/updates")).toBeTruthy();
});
it("gives each update view its own sidebar destination and read permission", () => {
  expect(updateSidebarItems.map((item) => item.path)).toEqual(
    updateViews.map(updateViewPath),
  );
  expect(
    updateSidebarItems.every((item) => item.permission === "settings:read"),
  ).toBe(true);
  expect(updateSidebarItems[0].end).toBe(true);
});
