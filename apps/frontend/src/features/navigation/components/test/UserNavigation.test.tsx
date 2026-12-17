// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { UserNavigation } from "../UserNavigation";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("links to service groups while keeping unavailable navigation disabled", () => {
  render(
    <MemoryRouter initialEntries={["/services/groups"]}>
      <UserNavigation />
    </MemoryRouter>,
  );
  const groups = screen.getByRole("link", {
    name: "dashboard.organization.title",
  });
  expect(groups.getAttribute("href")).toBe("/services/groups");
  expect(groups.getAttribute("aria-current")).toBe("page");
  expect(
    screen
      .getByText("sidebar.userNavigation.services")
      .closest("[aria-disabled=true]"),
  ).toBeTruthy();
});
