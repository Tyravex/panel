// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { actor } from "@/plugins/user-last-seen/runtime/test/fixtures";
import { pluginsApi, type PluginRecord } from "../../api/pluginsApi";
import { usePlugins } from "../usePlugins";
import { usePluginDetails } from "../usePluginDetails";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("../../api/pluginsApi", () => ({
  pluginsApi: { list: vi.fn(), getById: vi.fn() },
}));
const record = {
  id: "old-session",
  type: "LANGUAGE",
  status: "INSTALLED",
  version: "1.0.0",
} as PluginRecord;
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.resetAllMocks();
  useAuthStore.setState({ user: actor(["plugin:read"]), sessionVersion: 1 });
});
afterEach(() => {
  cleanup();
  client.clear();
  useAuthStore.setState({ user: null });
});
it("clears installed inventory on account changes and ignores late previous-session requests", async () => {
  let resolve!: (value: PluginRecord[]) => void;
  vi.mocked(pluginsApi.list)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValueOnce([]);
  const { result } = renderHook(() => usePlugins(), { wrapper });
  await waitFor(() => expect(pluginsApi.list).toHaveBeenCalledOnce());
  const oldSignal = vi.mocked(pluginsApi.list).mock.calls[0][0];
  act(() =>
    useAuthStore.setState({
      user: { ...actor(["plugin:read"]), id: 2 },
      sessionVersion: 2,
    }),
  );
  await waitFor(() => expect(pluginsApi.list).toHaveBeenCalledTimes(2));
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => resolve([record]));
  expect(result.current.plugins).toEqual([]);
});
it("removes cached details as soon as the current account loses plugin read permission", async () => {
  vi.mocked(pluginsApi.getById).mockResolvedValue(record);
  const { result } = renderHook(() => usePluginDetails(record.id), { wrapper });
  await waitFor(() => expect(result.current.plugin).toEqual(record));
  act(() => useAuthStore.setState({ user: actor([]) }));
  expect(result.current.plugin).toBeNull();
  expect(pluginsApi.getById).toHaveBeenCalledOnce();
});
