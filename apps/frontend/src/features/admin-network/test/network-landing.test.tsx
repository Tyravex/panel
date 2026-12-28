// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { NetworkLandingRedirect } from "../components/NetworkLandingRedirect";
const originalUser = useAuthStore.getState().user;
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: originalUser });
});
function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}
it.each([
  [["node:read", "network:read"], "/admin/network/addresses"],
  [["domain:read"], "/admin/network/domains"],
  [["network:read"], "/admin/network/overview"],
])(
  "redirects %j to an accessible default and preserves node selection",
  (permissions, expected) => {
    useAuthStore.setState({ user: { id: 42, permissions } as never });
    render(
      <MemoryRouter initialEntries={["/admin/network?nodeId=node&edit=1"]}>
        <Routes>
          <Route path="/admin/network" element={<NetworkLandingRedirect />} />
          <Route path="/admin/network/:view" element={<Location />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("status").textContent).toBe(
      `${expected}?nodeId=node&edit=1`,
    );
  },
);
