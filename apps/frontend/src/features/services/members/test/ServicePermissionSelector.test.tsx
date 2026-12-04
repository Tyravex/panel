// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { SERVICE_PERMISSIONS, type ServicePermission } from "@shared/types";
import { ServicePermissionSelector } from "../components/ServicePermissionSelector";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
function Editor() {
  const [selected, setSelected] = useState<ServicePermission[]>([
    "service:view",
  ]);
  return (
    <ServicePermissionSelector
      allowed={SERVICE_PERMISSIONS}
      selected={selected}
      onChange={setSelected}
    />
  );
}
it("groups modules and adds/removes only the read prerequisites of the selected action", () => {
  render(<Editor />);
  expect(
    screen.getByRole("group", { name: "serviceMembers.groups.network" }),
  ).toBeTruthy();
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "serviceMembers.permissions.service_domains_manage",
    }),
  );
  expect(
    (
      screen.getByRole("checkbox", {
        name: "serviceMembers.permissions.service_domains_view",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  expect(
    (
      screen.getByRole("checkbox", {
        name: "serviceMembers.permissions.service_network_view",
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "serviceMembers.permissions.service_domains_view",
    }),
  );
  expect(
    (
      screen.getByRole("checkbox", {
        name: "serviceMembers.permissions.service_domains_manage",
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
});
