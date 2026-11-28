// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { NodeAddressView } from "@shared/types";
import { NodeAddressForm } from "../addresses/NodeAddressForm";
import { NodeAddressEntries } from "../addresses/NodeAddressEntries";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const initial: NodeAddressView = {
  id: "address",
  nodeId: "node",
  name: "Games",
  host: "192.168.1.2",
  alias: null,
  bindIp: "0.0.0.0",
  ipv4: null,
  ipv6: null,
  isDefault: true,
  isEnabled: true,
  allocations: 1,
  reservations: 0,
  pools: 1,
};
it("separates the client address from a specific Docker interface", () => {
  const save = vi.fn();
  render(
    <NodeAddressForm busy={false} onDirtyChange={vi.fn()} onSave={save} />,
  );
  fireEvent.change(screen.getByLabelText("network.addresses.fields.name"), {
    target: { value: "LAN" },
  });
  fireEvent.change(screen.getByLabelText("network.addresses.fields.host"), {
    target: { value: "games.example.com" },
  });
  fireEvent.change(screen.getByLabelText("network.addresses.fields.bindIp"), {
    target: { value: "192.168.1.2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      name: "LAN",
      host: "games.example.com",
      bindIp: "192.168.1.2",
      isDefault: true,
    }),
  );
});
it("locks a bind interface already used by pools or services and clears default when disabling", () => {
  const save = vi.fn();
  render(
    <NodeAddressForm
      initial={initial}
      busy={false}
      onDirtyChange={vi.fn()}
      onSave={save}
    />,
  );
  expect(
    (
      screen.getByLabelText(
        "network.addresses.fields.bindIp",
      ) as HTMLInputElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByLabelText("network.addresses.enabled"));
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ isEnabled: false, isDefault: false }),
  );
});
it("shows several address records and opens the selected one for editing", () => {
  const edit = vi.fn();
  render(
    <NodeAddressEntries
      addresses={[
        initial,
        { ...initial, id: "second", name: "Private network", isDefault: false },
      ]}
      filter="all"
      canEdit
      onEdit={edit}
    />,
  );
  expect(screen.getByText("Games")).toBeTruthy();
  expect(screen.getByText("Private network")).toBeTruthy();
  fireEvent.click(
    screen.getAllByRole("button", { name: "network.addresses.editNamed" })[1],
  );
  expect(edit).toHaveBeenCalledWith(expect.objectContaining({ id: "second" }));
});
