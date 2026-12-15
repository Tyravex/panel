// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { NodeNetworkView } from "@shared/types";
import { NodeConnectionForm } from "../components/NodeConnectionForm";
import { PortPools } from "../components/PortPools";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("saves localhost as a connection address without requiring DNS or public IP", () => {
  const save = vi.fn();
  render(<NodeConnectionForm host={null} busy={false} canEdit onSave={save} />);
  fireEvent.change(screen.getByLabelText("network.connectionHost"), {
    target: { value: "localhost" },
  });
  fireEvent.click(screen.getByRole("button", { name: "network.save" }));
  expect(save).toHaveBeenCalledWith("localhost");
});
it("exposes informational text by click and closes it with Escape", () => {
  render(
    <InfoTip label="Info">Localhost works only on the same computer.</InfoTip>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Info" }));
  expect(screen.getByRole("tooltip").textContent).toContain("same computer");
  fireEvent.keyDown(screen.getByRole("button"), { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
});
const data: NodeNetworkView = {
  nodeId: "node",
  nodeName: "Node",
  connectionHost: "localhost",
  pools: [
    {
      id: "pool",
      startPort: 25565,
      endPort: 25566,
      protocol: "tcp",
      label: "Minecraft",
      isEnabled: true,
    },
  ],
  services: [{ id: "service", name: "Survival", installStatus: "DRAFT" }],
  allocations: [
    {
      id: "primary:service",
      port: 25565,
      protocol: "tcp",
      serviceId: "service",
      serviceName: "Survival",
      label: "Minecraft",
      published: false,
      primary: true,
    },
  ],
};
function panel() {
  const reserve = vi.fn(),
    release = vi.fn();
  render(
    <MemoryRouter>
      <PortPools
        data={data}
        busy={false}
        canEdit
        canReserve
        onToggle={vi.fn()}
        onPortState={vi.fn()}
        onRemove={vi.fn()}
        onReserve={reserve}
        onRelease={release}
      />
    </MemoryRouter>,
  );
  return { reserve, release };
}
it("shows existing primary allocations and does not offer releasing them as generic reservations", () => {
  panel();
  expect(screen.getByText("network.primary")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "network.release" })).toBeNull();
});
it("requires choosing a node service before reserving a free port", () => {
  const { reserve } = panel();
  const button = screen.getByRole("button", {
    name: "network.reserve",
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("network.assignService"), {
    target: { value: "service" },
  });
  fireEvent.click(button);
  expect(reserve).toHaveBeenCalledWith({
    serviceId: "service",
    port: 25566,
    protocol: "tcp",
    label: "",
  });
});
