// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ConfigurationChanges } from "../components/ConfigurationChanges";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      options?.defaultValue ?? key,
  }),
}));
afterEach(cleanup);
it("renders untrusted values as text, hides technical details initially and masks sensitive fields", () => {
  const payload = "<img src=x onerror=alert(1)>";
  render(
    <ConfigurationChanges
      changes={[
        { field: "name", before: "Old", after: payload },
        { field: "apiToken", before: "previous-token", after: "new-token" },
      ]}
    />,
  );
  expect(screen.getByRole("table")).toBeTruthy();
  expect(screen.getByText(payload)).toBeTruthy();
  expect(document.querySelector("img,script,[onerror]")).toBeNull();
  expect(document.querySelector("details")?.open).toBe(false);
  expect(document.body.textContent).not.toContain("previous-token");
  expect(document.body.textContent).not.toContain("new-token");
});
