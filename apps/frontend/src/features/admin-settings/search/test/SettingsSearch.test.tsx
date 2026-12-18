// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SettingsSearch } from "../components/SettingsSearch";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        "adminSettings.configuration.fields.port": "SMTP Port",
        "adminSettings.configuration.sections.mail": "Mail",
      })[key] ?? key,
  }),
}));
afterEach(cleanup);
it("offers permitted field links and clears the search after choosing a result", () => {
  render(
    <MemoryRouter>
      <SettingsSearch permissions={["mail:read"]} />
    </MemoryRouter>,
  );
  const input = screen.getByRole("searchbox", {
    name: "adminSettings.workspace.search",
  });
  fireEvent.change(input, { target: { value: "smtp port" } });
  const link = screen.getByRole("link", { name: "SMTP Port Mail" });
  expect(link.getAttribute("href")).toBe(
    "/admin/settings/system/mail/edit?field=port",
  );
  fireEvent.click(link);
  expect((input as HTMLInputElement).value).toBe("");
  expect(screen.queryByRole("link")).toBeNull();
});
it("shows an empty result without exposing fields from a section the user cannot read", () => {
  render(
    <MemoryRouter>
      <SettingsSearch permissions={["settings:read"]} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "smtp port" },
  });
  expect(
    screen.getByText("adminSettings.workspace.noSearchResults"),
  ).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
});
