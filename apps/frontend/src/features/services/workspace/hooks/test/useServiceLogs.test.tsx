// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { useServiceLogs } from "../useServiceLogs";
import { workspaceCommand } from "@/entities/service/api/workspace.api";

vi.mock("@/entities/service/api/workspace.api", () => ({ workspaceCommand: vi.fn() }));
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
afterEach(() => {
  cleanup();
  client.clear();
  vi.clearAllMocks();
  useAuthStore.setState({ user: null, sessionVersion: 0 });
});

it("fetches only console logs when the view is active and isolates renewed sessions", async () => {
  useAuthStore.setState({ user: { id: 7 } as User });
  vi.mocked(workspaceCommand).mockResolvedValue({ logs: "application-output" });
  const hook = renderHook(
    ({ enabled }) => useServiceLogs("service-1", enabled),
    { wrapper, initialProps: { enabled: false } },
  );
  expect(workspaceCommand).not.toHaveBeenCalled();
  hook.rerender({ enabled: true });
  await waitFor(() =>
    expect(hook.result.current.data?.logs).toBe("application-output"),
  );
  expect(workspaceCommand).toHaveBeenCalledWith(
    "service-1",
    "runtime.logs",
    {},
    expect.any(AbortSignal),
  );
  act(() => useAuthStore.setState({ sessionVersion: 1 }));
  await waitFor(() => expect(workspaceCommand).toHaveBeenCalledTimes(2));
});
