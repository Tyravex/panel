// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import type { AdminNetworkNode } from "@shared/types";
import { NetworkAddressList } from "../components/NetworkAddressList";
import { NetworkAddressFilter } from "../components/NetworkAddressFilter";
import type { AddressFilter } from "../config/addressOptions";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, params?: { name?: string }) =>
      key === "network.admin.nodeAddresses" ? `${key}: ${params?.name}` : key,
  }),
}));
const originalPrivacy = usePrivacyMode.getState().enabled;
afterEach(() => {
  cleanup();
  usePrivacyMode.setState({ enabled: originalPrivacy });
  vi.clearAllMocks();
});
const node: AdminNetworkNode = {
  id: "node",
  name: "First node",
  connectionHost: "192.168.1.5",
  endpoint: {
    hostname: "node.example.com",
    ipv4: "203.0.113.10",
    ipv6: "2001:db8::1",
  },
  pools: 1,
  primaryPorts: 2,
  reservations: 0,
};
const onEdit = vi.fn();
function List({ canEdit = true }: { canEdit?: boolean }) {
  const [filter, setFilter] = useState<AddressFilter>("all");
  return (
    <MemoryRouter>
      <NetworkAddressFilter value={filter} onChange={setFilter} />
      <NetworkAddressList
        rows={[
          node,
          {
            ...node,
            id: "other",
            name: "Second node",
            connectionHost: "localhost",
          },
        ]}
        filter={filter}
        canEdit={canEdit}
        onEdit={onEdit}
        onPorts={vi.fn()}
      />
    </MemoryRouter>
  );
}
it("expands individual nodes and filters rows by address type", () => {
  render(<List />);
  expect(screen.getByText("192.168.1.5")).toBeTruthy();
  expect(screen.queryByText("localhost")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Second node/ }));
  expect(screen.getByText("localhost")).toBeTruthy();
  fireEvent.change(
    screen.getByRole("combobox", { name: "network.admin.addressType" }),
    { target: { value: "ipv6" } },
  );
  expect(screen.queryByText("192.168.1.5")).toBeNull();
  expect(screen.getAllByText("2001:db8::1")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: /First node/ }));
  expect(screen.getAllByText("2001:db8::1")).toHaveLength(1);
});
it("edits the selected node and address kind", () => {
  render(<List />);
  const region = screen.getByRole("region", {
    name: "network.admin.nodeAddresses: First node",
  });
  const row = within(region).getByRole("group", {
    name: "network.admin.addressKind.ipv4",
  });
  fireEvent.click(
    within(row).getByRole("button", { name: "network.admin.editAddress" }),
  );
  expect(onEdit).toHaveBeenLastCalledWith(node, "ipv4");
});
it("hides editing for read-only staff and masks addresses in Privacy mode", () => {
  usePrivacyMode.setState({ enabled: true });
  render(<List canEdit={false} />);
  expect(
    screen.queryByRole("button", { name: "network.admin.editAddress" }),
  ).toBeNull();
  expect(screen.queryByText("192.168.1.5")).toBeNull();
  expect(screen.queryByText("node.example.com")).toBeNull();
  expect(screen.getAllByLabelText("Navbar.Privacy.hiddenAddress")).toHaveLength(
    4,
  );
});
