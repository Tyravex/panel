// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useServiceRuntime } from "../useServiceRuntime";
import { workspaceCommand } from "@/entities/service/api/workspace.api";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { runtimePollInterval } from "../../lib/runtimePolling";

vi.mock("@/entities/service/api/workspace.api", () => ({ workspaceCommand: vi.fn() }));
const clients: QueryClient[] = [];
function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  vi.clearAllMocks();
  vi.useRealTimers();
  useAuthStore.setState({ user: null });
});

describe("Runtime request lifecycle", () => {
  it("backs off consecutive failures and restores the normal interval after recovery", async () => {
    vi.useFakeTimers();
    act(() => useAuthStore.setState({ user: { id: 7 } as User }));
    const error = new Error("Agent unavailable");
    vi.mocked(workspaceCommand)
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error)
      .mockResolvedValue({
        running: true,
        measuredAt: new Date().toISOString(),
      });
    const { result } = renderHook(() => useServiceRuntime("service", true), {
      wrapper: wrapper(),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(workspaceCommand).toHaveBeenCalledTimes(1);
    expect(vi.mocked(workspaceCommand).mock.calls[0][1]).toBe(
      "runtime.metrics",
    );
    const first = runtimePollInterval(
      "7:service",
      undefined,
      1,
      error,
    ) as number;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(first - 1);
    });
    expect(workspaceCommand).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(workspaceCommand).toHaveBeenCalledTimes(2);
    const second = runtimePollInterval(
      "7:service",
      undefined,
      2,
      error,
    ) as number;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(second);
    });
    expect(workspaceCommand).toHaveBeenCalledTimes(3);
    // React Query notifies React observers on a subsequent timer tick.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(result.current.isSuccess).toBe(true);
    const healthy = runtimePollInterval("7:service", true, 0, null) as number;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(healthy);
    });
    expect(workspaceCommand).toHaveBeenCalledTimes(4);
  });

  it("does not request runtime data until authenticated and enabled", async () => {
    const { rerender, result } = renderHook(
      ({ enabled }) => useServiceRuntime("service", enabled),
      { wrapper: wrapper(), initialProps: { enabled: false } },
    );
    expect(workspaceCommand).not.toHaveBeenCalled();
    act(() => useAuthStore.setState({ user: { id: 7 } as User }));
    expect(workspaceCommand).not.toHaveBeenCalled();
    vi.mocked(workspaceCommand).mockResolvedValue({
      running: true,
      measuredAt: new Date().toISOString(),
    });
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(workspaceCommand).toHaveBeenCalledTimes(1);
    expect(vi.mocked(workspaceCommand).mock.calls[0][3]).toBeInstanceOf(
      AbortSignal,
    );
  });

  it("aborts an obsolete request when switching services", async () => {
    act(() => useAuthStore.setState({ user: { id: 7 } as User }));
    vi.mocked(workspaceCommand).mockImplementation(
      () => new Promise(() => undefined),
    );
    const { rerender } = renderHook(({ id }) => useServiceRuntime(id, true), {
      wrapper: wrapper(),
      initialProps: { id: "first" },
    });
    await waitFor(() => expect(workspaceCommand).toHaveBeenCalledTimes(1));
    const signal = vi.mocked(workspaceCommand).mock.calls[0][3];
    rerender({ id: "second" });
    await waitFor(() => expect(workspaceCommand).toHaveBeenCalledTimes(2));
    expect(signal?.aborted).toBe(true);
  });

  it("keeps owner and admin runtime data in separate caches and selects the matching endpoint", async () => {
    useAuthStore.setState({ user: { id: 7 } as User });
    vi.mocked(workspaceCommand).mockImplementation(
      async (_id, _operation, _args, _signal, admin) =>
        ({
          running: admin === true,
          measuredAt: new Date().toISOString(),
        }) as never,
    );
    const { result } = renderHook(
      () => ({
        owner: useServiceRuntime("service", true),
        admin: useServiceRuntime("service", true, true),
      }),
      { wrapper: wrapper() },
    );
    await waitFor(() =>
      expect(
        result.current.owner.isSuccess && result.current.admin.isSuccess,
      ).toBe(true),
    );
    expect(result.current.owner.data?.running).toBe(false);
    expect(result.current.admin.data?.running).toBe(true);
    expect(
      vi
        .mocked(workspaceCommand)
        .mock.calls.map((call) => call[4])
        .sort(),
    ).toEqual([false, true]);
  });
});
