// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { RouteErrorPage } from "../RouteErrorPage";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/widgets/footer", () => ({ Footer: () => <footer>Tyravex</footer> }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("keeps route failures recoverable without displaying internal error details", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  function BrokenPage(): never {
    throw new Error("internal-database-path-fixture");
  }
  const router = createMemoryRouter([
    { path: "/", element: <BrokenPage />, errorElement: <RouteErrorPage /> },
  ]);
  render(<RouterProvider router={router} />);
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toBe("common.error");
  expect(screen.getByRole("button", { name: "common.retry" })).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe("/dashboard");
  expect(document.body.textContent).not.toContain(
    "internal-database-path-fixture",
  );
  expect(document.body.textContent).not.toContain(
    "Unexpected Application Error",
  );
  router.dispose();
});
