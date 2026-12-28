// @vitest-environment jsdom
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ServicePermission } from "@shared/types";
import { ServiceAccessContext } from "../../../access/ServiceAccessContext";
import {
  useMinecraftAvailability,
  useMinecraftRead,
} from "../hooks/useMinecraftTools";

const mock = vi.hoisted(() => ({ read: vi.fn(), availability: vi.fn() }));
vi.mock("../api/minecraftToolsApi", () => ({ minecraftToolsApi: mock }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 8 }, sessionVersion: 1 }),
}));
let permissions: ServicePermission[];
let client: QueryClient;
function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={client}>
      <ServiceAccessContext.Provider
        value={{
          id: "s",
          name: "Minecraft",
          access: { serviceId: "s", ownerId: 7, isOwner: false, permissions },
        }}
      >
        {children}
      </ServiceAccessContext.Provider>
    </QueryClientProvider>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  permissions = ["service:view"];
  mock.read.mockResolvedValue({ private: "authorized module data" });
  mock.availability.mockResolvedValue({ installed: true, agentReady: true });
});
afterEach(() => {
  cleanup();
  client.clear();
});
it.each([
  ["status", "service:minecraft:players:view"],
  ["players", "service:minecraft:players:view"],
  ["worlds", "service:minecraft:worlds:view"],
  ["config", "service:minecraft:configuration:view"],
  ["icon", "service:appearance:view"],
  ["diagnostics", "service:minecraft:diagnostics:view"],
  ["extensions", "service:minecraft:extensions:view"],
] as const)(
  "does not request or reuse cached %s without its module grant",
  async (view, grant) => {
    const { result, rerender } = renderHook(
      () => useMinecraftRead<{ private: string }>("s", view),
      { wrapper: Wrapper },
    );
    expect(result.current.data).toBeUndefined();
    expect(mock.read).not.toHaveBeenCalled();
    permissions = ["service:view", grant];
    rerender();
    await waitFor(() =>
      expect(result.current.data?.private).toBe("authorized module data"),
    );
    expect(mock.read).toHaveBeenCalledTimes(1);
    permissions = ["service:view"];
    rerender();
    expect(result.current.data).toBeUndefined();
    expect(mock.read).toHaveBeenCalledTimes(1);
  },
);
it("keeps availability private until at least one Minecraft module is readable", async () => {
  const { result, rerender } = renderHook(() => useMinecraftAvailability("s"), {
    wrapper: Wrapper,
  });
  expect(mock.availability).not.toHaveBeenCalled();
  permissions = ["service:view", "service:minecraft:worlds:view"];
  rerender();
  await waitFor(() => expect(result.current.data?.installed).toBe(true));
  permissions = ["service:view"];
  rerender();
  expect(result.current.data).toBeUndefined();
});
it("leaves administrator authorization to the existing global API guards", async () => {
  const { result } = renderHook(
    () => useMinecraftRead<{ private: string }>("s", "config", true, true),
    { wrapper: Wrapper },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(mock.read).toHaveBeenCalledWith(
    "s",
    "config",
    expect.any(AbortSignal),
    true,
  );
});
it("removes cached action capabilities immediately when the action grant is revoked", async () => {
  permissions = [
    "service:view",
    "service:minecraft:players:view",
    "service:minecraft:moderate",
  ];
  mock.availability.mockResolvedValue({
    installed: true,
    agentReady: true,
    canModerate: true,
  });
  const { result, rerender } = renderHook(() => useMinecraftAvailability("s"), {
    wrapper: Wrapper,
  });
  await waitFor(() => expect(result.current.data?.canModerate).toBe(true));
  permissions = ["service:view", "service:minecraft:players:view"];
  rerender();
  expect(result.current.data?.canModerate).toBe(false);
  expect(mock.availability).toHaveBeenCalledTimes(1);
});
