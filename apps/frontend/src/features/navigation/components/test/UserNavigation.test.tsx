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

it("uses the same destinations and disabled behavior in the icon rail", () => {
  render(
    <MemoryRouter initialEntries={["/services/groups"]}>
      <UserNavigation iconOnly />
    </MemoryRouter>,
  );
  expect(
    screen
      .getByRole("link", { name: "dashboard.organization.title" })
      .getAttribute("aria-current"),
  ).toBe("page");
  const disabled = screen.getByRole("link", {
    name: "sidebar.userNavigation.services",
  });
  expect(disabled.getAttribute("aria-disabled")).toBe("true");
  expect(disabled.getAttribute("href")).toBeNull();
});
