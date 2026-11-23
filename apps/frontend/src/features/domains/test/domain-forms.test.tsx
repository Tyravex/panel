// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ServiceDomainsView, ServiceDomainView } from "@shared/types";
import { AddDomainForm } from "../components/AddDomainForm";
import { ServiceDomainCard } from "../components/ServiceDomainCard";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const data: ServiceDomainsView = {
  serviceId: "service-1",
  serviceName: "Survival",
  enabled: true,
  allowCustom: true,
  limits: { managed: 1, custom: 2 },
  zones: [{ id: "zone-1", hostname: "games.example.com" }],
  domains: [],
  endpoint: null,
};
const domain: ServiceDomainView = {
  id: "domain-1",
  hostname: "mc.example.net",
  alias: "",
  kind: "CUSTOM",
  status: "PENDING",
  errorCode: "DOMAIN_OWNERSHIP_PENDING",
  verifiedAt: null,
  checkedAt: null,
  records: [
    {
      type: "TXT",
      name: "_tyravex.mc.example.net",
      content: "tyravex-verification=proof",
    },
  ],
  connection: "mc.example.net",
  isPrimary: true,
};
it("does not allow adding addresses while the system is disabled", () => {
  render(
    <AddDomainForm
      data={{ ...data, enabled: false }}
      busy={false}
      onAdd={vi.fn()}
    />,
  );
  expect(
    (screen.getByRole("button", { name: "domains.add" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("submits an explicitly chosen prefix and the selected hosting zone", async () => {
  const add = vi.fn().mockResolvedValue(true);
  render(<AddDomainForm data={data} busy={false} onAdd={add} />);
  fireEvent.change(screen.getByLabelText("domains.prefix"), {
    target: { value: "survival" },
  });
  fireEvent.click(screen.getByRole("button", { name: "domains.add" }));
  await waitFor(() =>
    expect(add).toHaveBeenCalledWith({
      kind: "MANAGED",
      zoneId: "zone-1",
      prefix: "survival",
      alias: "",
    }),
  );
});
it("enforces quota in the visible form", () => {
  render(
    <AddDomainForm
      data={{ ...data, domains: [{ ...domain, kind: "MANAGED" }] }}
      busy={false}
      onAdd={vi.fn()}
    />,
  );
  expect(
    (screen.getByRole("button", { name: "domains.add" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("shows TXT verification instructions and the pending status", () => {
  render(<ServiceDomainCard domain={domain} busy={false} onAction={vi.fn()} />);
  expect(screen.getByText("domains.status.PENDING")).toBeTruthy();
  expect(
    screen.getByText("domains.errors.DOMAIN_OWNERSHIP_PENDING"),
  ).toBeTruthy();
  expect(screen.getByText("tyravex-verification=proof")).toBeTruthy();
});
it("asks for confirmation before requesting domain removal", () => {
  const action = vi.fn();
  render(<ServiceDomainCard domain={domain} busy={false} onAction={action} />);
  fireEvent.click(screen.getByRole("button", { name: "domains.remove" }));
  expect(action).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "domains.confirmRemove" }),
  );
  expect(action).toHaveBeenCalledWith("remove");
});
