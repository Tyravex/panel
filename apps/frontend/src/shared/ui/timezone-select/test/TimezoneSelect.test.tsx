// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TimezoneSelect } from "../TimezoneSelect";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "pl" },
  }),
}));
afterEach(cleanup);
it("keeps the initial selection empty and allows searching IANA zones", () => {
  const change = vi.fn();
  render(<TimezoneSelect value="" onChange={change} />);
  const select = screen.getByRole("combobox") as HTMLSelectElement;
  expect(select.value).toBe("");
  expect(select.required).toBe(true);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Warsaw" },
  });
  expect(screen.getByRole("option", { name: /Europe\/Warsaw/ })).toBeTruthy();
  expect(screen.queryByRole("option", { name: /Asia\/Tokyo/ })).toBeNull();
  fireEvent.change(select, { target: { value: "Europe/Warsaw" } });
  expect(change).toHaveBeenCalledWith("Europe/Warsaw");
});
