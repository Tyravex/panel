// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import {
  emptyAlertRecipients,
  type AlertRecipientDirectory,
} from "@shared/types";
import { AlertRecipientEditor } from "../components/AlertRecipientEditor";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("preserves selected users and permissions outside a bounded directory during edits", () => {
  const change = vi.fn(),
    directory: AlertRecipientDirectory = {
      roles: [],
      users: [{ id: 7, username: "Known", roles: [] }],
      permissions: ["node:read"],
      canReadUsers: true,
      canReadRoles: true,
      userLimit: 200,
      roleLimit: 100,
    };
  render(
    <AlertRecipientEditor
      value={{
        ...emptyAlertRecipients(),
        userIds: [999],
        permissions: ["system:read"],
      }}
      onChange={change}
      directory={directory}
    />,
  );
  const individuals = screen.getByLabelText(
    "adminSettings.alertManagement.individuals",
  ) as HTMLSelectElement;
  individuals.options[0].selected = true;
  fireEvent.change(individuals);
  expect(change.mock.calls[0][0].userIds).toEqual([999, 7]);
  const permissions = screen.getByLabelText(
    "adminSettings.alertManagement.permissionCriteria",
  ) as HTMLSelectElement;
  permissions.options[0].selected = true;
  fireEvent.change(permissions);
  expect(change.mock.calls[1][0].permissions).toEqual([
    "system:read",
    "node:read",
  ]);
});
