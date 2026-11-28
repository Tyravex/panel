// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DomainZoneForm } from "../components/DomainZoneForm";
import { CloudflareSetupGuide } from "../components/CloudflareSetupGuide";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("opens a Cloudflare-specific form without asking for credentials in the browser", () => {
  render(
    <DomainZoneForm
      initialProvider="CLOUDFLARE"
      busy={false}
      onSave={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  expect(
    (screen.getByLabelText("domains.provider") as HTMLSelectElement).value,
  ).toBe("CLOUDFLARE");
  expect(screen.getByLabelText(/domains.providerZoneId/)).toBeTruthy();
  expect(document.querySelector('input[type="password"]')).toBeNull();
  fireEvent.change(screen.getByLabelText("domains.provider"), {
    target: { value: "MANUAL" },
  });
  expect(screen.queryByLabelText(/domains.providerZoneId/)).toBeNull();
  expect(
    (screen.getByLabelText("domains.automatic") as HTMLInputElement).disabled,
  ).toBe(true);
});
it("shows backend setup instructions and a primary documentation link", () => {
  render(<CloudflareSetupGuide configured={false} />);
  expect(screen.getByText("DOMAIN_CLOUDFLARE_API_TOKEN")).toBeTruthy();
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "https://developers.cloudflare.com/fundamentals/api/get-started/create-token/",
  );
  expect(document.querySelector("details")?.open).toBe(true);
});
