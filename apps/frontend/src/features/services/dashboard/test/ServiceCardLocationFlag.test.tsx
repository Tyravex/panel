// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ServiceCardLocationFlag } from "../components/ServiceCardLocationFlag";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (_key: string, values: { country: string }) =>
      `Node location: ${values.country}`,
    i18n: { language: "en" },
  }),
}));
afterEach(cleanup);
it("renders a local flag with an accessible country label and no external image request", () => {
  const { container } = render(<ServiceCardLocationFlag country="Niemcy" />);
  expect(
    screen
      .getByRole("img", { name: "Node location: Germany" })
      .classList.contains("fi-de"),
  ).toBe(true);
  expect(container.querySelector("img")).toBeNull();
  expect(container.innerHTML).not.toContain("http");
});
it.each([null, undefined, "", "Unknown", "__proto__"])(
  "renders nothing for a missing or unrecognized country: %s",
  (country) => {
    const { container } = render(<ServiceCardLocationFlag country={country} />);
    expect(container.innerHTML).toBe("");
  },
);
