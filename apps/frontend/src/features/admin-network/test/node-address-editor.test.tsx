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
import { NodeAddressEditor } from "../components/NodeAddressEditor";
import { networkApi } from "@/features/node-network/network.api";
import { domainsApi } from "@/features/domains/api/domainsApi";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/features/node-network/network.api", () => ({
  networkApi: { host: vi.fn().mockResolvedValue({}) },
}));
vi.mock("@/features/domains/api/domainsApi", () => ({
  domainsApi: { endpoint: vi.fn().mockResolvedValue({}) },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({
    markSaved: vi.fn(),
    requestAction: (work: () => void) => work(),
  }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("saves a local connection address without writing a public DNS endpoint", async () => {
  const close = vi.fn();
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <NodeAddressEditor
        node={{
          id: "node",
          name: "Test node",
          connectionHost: null,
          endpoint: null,
          pools: 0,
          primaryPorts: 0,
          reservations: 0,
        }}
        onClose={close}
      />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("network.connectionHost"), {
    target: { value: "localhost" },
  });
  fireEvent.click(screen.getByRole("button", { name: "network.save" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(networkApi.host).toHaveBeenCalledWith("node", "localhost");
  expect(domainsApi.endpoint).not.toHaveBeenCalled();
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: ["service-installation-readiness"],
  });
});
it("opens the chosen public field and preserves the other endpoint values when saving", async () => {
  const close = vi.fn();
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <NodeAddressEditor
        initialKind="ipv4"
        onClose={close}
        node={{
          id: "node",
          name: "Test node",
          connectionHost: "localhost",
          endpoint: {
            hostname: "node.example.com",
            ipv4: "203.0.113.1",
            ipv6: "2001:db8::1",
          },
          pools: 1,
          primaryPorts: 0,
          reservations: 0,
        }}
      />
    </QueryClientProvider>,
  );
  expect(
    (
      screen.getByRole("combobox", {
        name: "network.admin.addressType",
      }) as HTMLSelectElement
    ).value,
  ).toBe("ipv4");
  fireEvent.change(screen.getByLabelText("domains.ipv4"), {
    target: { value: "203.0.113.2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "domains.save" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(domainsApi.endpoint).toHaveBeenCalledWith("node", {
    hostname: "node.example.com",
    ipv4: "203.0.113.2",
    ipv6: "2001:db8::1",
  });
  expect(networkApi.host).not.toHaveBeenCalled();
});
it("discards unsaved public changes when a mode switch is confirmed", () => {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <NodeAddressEditor
        initialKind="ipv4"
        onClose={vi.fn()}
        node={{
          id: "node",
          name: "Test node",
          connectionHost: "localhost",
          endpoint: {
            hostname: "node.example.com",
            ipv4: "203.0.113.1",
            ipv6: null,
          },
          pools: 1,
          primaryPorts: 0,
          reservations: 0,
        }}
      />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("domains.ipv4"), {
    target: { value: "203.0.113.2" },
  });
  fireEvent.change(
    screen.getByRole("combobox", { name: "network.admin.addressType" }),
    { target: { value: "hostname" } },
  );
  expect(
    (screen.getByLabelText("domains.ipv4") as HTMLInputElement).value,
  ).toBe("203.0.113.1");
  expect(domainsApi.endpoint).not.toHaveBeenCalled();
});
