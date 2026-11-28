// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { NodeNetworkView } from "@shared/types";
import { PortPoolEntries } from "../components/PortPoolEntries";
import { PortPoolForm } from "../components/PortPoolForm";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
const data: NodeNetworkView = {
  nodeId: "node",
  nodeName: "Node",
  connectionHost: "localhost",
  services: [],
  allocations: [],
  pools: [
    {
      id: "pool",
      startPort: 25565,
      endPort: 25566,
      protocol: "tcp",
      label: "",
      isEnabled: true,
    },
  ],
};
function show(value = data, canEdit = true) {
  const onState = vi.fn(),
    onReserve = vi.fn();
  render(
    <MemoryRouter>
      <PortPoolEntries
        data={value}
        pool={value.pools[0]}
        ports={[25565, 25566]}
        busy={false}
        canEdit={canEdit}
        canReserve
        serviceId="service"
        label=""
        onState={onState}
        onReserve={onReserve}
        onRelease={vi.fn()}
      />
    </MemoryRouter>,
  );
  return { onState, onReserve };
}
it("prevents reserving a disabled port and offers enabling it", () => {
  const value = {
    ...data,
    pools: [
      {
        ...data.pools[0],
        exclusions: [{ hostPort: 25565, state: "DISABLED" as const }],
      },
    ],
  };
  const { onState, onReserve } = show(value);
  const row = screen.getByText("25565/tcp").closest("tr")!;
  fireEvent.click(within(row).getByRole("button", { name: "network.reserve" }));
  expect(onReserve).not.toHaveBeenCalled();
  fireEvent.click(
    within(row).getByRole("button", { name: "network.enablePort" }),
  );
  expect(onState).toHaveBeenCalledWith("pool", 25565, "ENABLED");
});
it("requires confirmation before removing a free port", () => {
  const { onState } = show();
  fireEvent.click(
    screen.getAllByRole("button", { name: "network.removePort" })[0],
  );
  expect(onState).not.toHaveBeenCalled();
  fireEvent.click(
    within(screen.getByRole("alert")).getByRole("button", {
      name: "network.confirm",
    }),
  );
  expect(onState).toHaveBeenCalledWith("pool", 25565, "REMOVED");
});
it("keeps removed ports hidden until requested and allows restoring them", () => {
  const { onState } = show({
    ...data,
    pools: [
      { ...data.pools[0], exclusions: [{ hostPort: 25565, state: "REMOVED" }] },
    ],
  });
  expect(screen.queryByText("25565/tcp")).toBeNull();
  fireEvent.click(screen.getByLabelText("network.showRemovedPorts"));
  fireEvent.click(screen.getByRole("button", { name: "network.restorePort" }));
  expect(onState).toHaveBeenCalledWith("pool", 25565, "ENABLED");
});
it("blocks removal of an occupied port and links its service", () => {
  const { onState } = show({
    ...data,
    allocations: [
      {
        id: "primary:service",
        port: 25565,
        protocol: "tcp",
        serviceId: "service",
        serviceName: "Survival",
        label: "",
        published: false,
        primary: true,
      },
    ],
  });
  const row = screen.getByText("25565/tcp").closest("tr")!;
  fireEvent.click(
    within(row).getByRole("button", { name: "network.removePort" }),
  );
  expect(onState).not.toHaveBeenCalled();
  expect(within(row).getByRole("link").getAttribute("href")).toBe(
    "/admin/services/service",
  );
});
it("hides state changes from read-only administrators", () => {
  show(data, false);
  expect(
    screen.queryByRole("button", { name: "network.disablePort" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "network.removePort" }),
  ).toBeNull();
});
it("creates a single-port pool by default and preserves an explicitly selected range", () => {
  const save = vi.fn().mockResolvedValue(true);
  render(<PortPoolForm busy={false} onSave={save} />);
  const form = screen
    .getByRole("button", { name: "network.addPool" })
    .closest("form")!;
  fireEvent.submit(form);
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ startPort: 25565, endPort: 25565 }),
  );
  fireEvent.change(screen.getByLabelText("network.portMode"), {
    target: { value: "range" },
  });
  fireEvent.submit(form);
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({ startPort: 25565, endPort: 25575 }),
  );
});
