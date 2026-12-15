// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MINECRAFT_NETWORK, type ServiceNetworkView } from "@shared/types";
import { ServiceNetworkForm } from "../components/ServiceNetworkForm";
import { ServicePortTable } from "../components/ServicePortTable";
import { networkApi } from "../network.api";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../network.api", () => ({
  networkApi: { configure: vi.fn().mockResolvedValue({ saved: true }) },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const data: ServiceNetworkView = {
  serviceId: "service",
  connectionHost: "localhost",
  addressScope: "LOCAL",
  allocations: [],
  requirements: MINECRAFT_NETWORK,
  blockers: [],
  editable: true,
  expectedUpdatedAt: "2026-11-27T00:00:00.000Z",
};
function form(value = data) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ServiceNetworkForm data={value} admin />
    </QueryClientProvider>,
  );
}
it("allocates a required game group automatically without exposing the optional toggle", async () => {
  form();
  expect(screen.queryByLabelText("network.ui.enableIncoming")).toBeNull();
  fireEvent.submit(
    screen
      .getByRole("button", { name: "network.ui.allocate" })
      .closest("form")!,
  );
  await waitFor(() =>
    expect(networkApi.configure).toHaveBeenCalledWith("service", true, {
      expectedUpdatedAt: data.expectedUpdatedAt,
      enabled: true,
    }),
  );
});
it("keeps bots outbound-only until an administrator explicitly enables incoming traffic", async () => {
  form({ ...data, requirements: { ...MINECRAFT_NETWORK, mode: "optional" } });
  expect(
    (screen.getByLabelText("network.ui.enableIncoming") as HTMLInputElement)
      .checked,
  ).toBe(false);
  fireEvent.click(screen.getByLabelText("network.ui.enableIncoming"));
  fireEvent.submit(
    screen
      .getByRole("button", { name: "network.ui.allocate" })
      .closest("form")!,
  );
  await waitFor(() =>
    expect(networkApi.configure).toHaveBeenCalledWith(
      "service",
      true,
      expect.objectContaining({ enabled: true }),
    ),
  );
});
it("submits the selected node address with its port group", async () => {
  form({
    ...data,
    addresses: [
      {
        id: "main",
        name: "Main",
        host: "192.0.2.1",
        isDefault: true,
        isEnabled: true,
      },
      {
        id: "second",
        name: "Second",
        host: "192.0.2.2",
        isDefault: false,
        isEnabled: true,
      },
    ],
  });
  fireEvent.change(
    screen.getByRole("combobox", { name: "network.addresses.choose" }),
    { target: { value: "second" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "network.ui.allocate" }));
  await waitFor(() =>
    expect(networkApi.configure).toHaveBeenCalledWith("service", true, {
      expectedUpdatedAt: data.expectedUpdatedAt,
      enabled: true,
      addressId: "second",
    }),
  );
});
it("requires a stopped and editable service before allowing port changes", () => {
  form({ ...data, editable: false });
  expect(screen.getByText("network.ui.locked")).toBeTruthy();
  expect(
    (
      screen.getByRole("button", {
        name: "network.ui.allocate",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
it("never offers a network mutation form on an owner page", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ServiceNetworkForm data={data} />
    </QueryClientProvider>,
  );
  expect(screen.getByText("network.ui.adminManaged")).toBeTruthy();
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "network.ui.allocate" }),
  ).toBeNull();
  expect(networkApi.configure).not.toHaveBeenCalled();
});
it("distinguishes reservations from confirmed or mismatched Docker bindings", () => {
  render(
    <ServicePortTable
      data={{
        ...data,
        allocations: [
          {
            port: 25565,
            protocol: "tcp",
            address: "localhost:25565",
            label: "game",
            published: false,
            primary: true,
            publication: "RESERVED",
          },
          {
            port: 2457,
            protocol: "udp",
            address: "localhost:2457",
            label: "query",
            published: true,
            publication: "CONFIRMED",
          },
        ],
      }}
    />,
  );
  expect(screen.getByText("network.ui.state.RESERVED")).toBeTruthy();
  expect(screen.getByText("network.ui.state.CONFIRMED")).toBeTruthy();
});
