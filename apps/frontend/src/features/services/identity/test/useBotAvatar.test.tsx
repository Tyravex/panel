// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useBotAvatar } from "../hooks/useBotIdentity";
import { useBotIdentitySelection } from "../model/botIdentitySelection.store";
const get = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/client", () => ({ api: { get } }));
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuthStore.setState({
    sessionVersion: 1,
    user: { id: 7 } as NonNullable<
      ReturnType<typeof useAuthStore.getState>["user"]
    >,
  });
  useBotIdentitySelection.setState({ byAccount: {} });
  URL.createObjectURL = vi.fn(() => "blob:avatar");
  URL.revokeObjectURL = vi.fn();
  const blob = new Blob(["image"], { type: "image/png" });
  get.mockImplementation((path: string) =>
    Promise.resolve({
      data: path.endsWith("/avatar")
        ? blob
        : { status: "READY", avatarVersion: "v1", name: "Bot" },
    }),
  );
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.useRealTimers();
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
describe("Shared bot avatars", () => {
  it("retains the shared image during a background refresh and temporary remote outage", async () => {
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(hook.result.current.url).toBe("blob:avatar"));
    get.mockResolvedValue({
      data: {
        status: "READY",
        avatarVersion: "v1",
        stale: true,
        refreshing: true,
      },
    });
    await act(async () => {
      await hook.result.current.refetch();
    });
    expect(hook.result.current.url).toBe("blob:avatar");
    await waitFor(() =>
      expect(hook.result.current.data?.refreshing).toBe(true),
    );
    get.mockResolvedValue({
      data: { status: "REMOTE_UNAVAILABLE", avatarVersion: "v1", stale: true },
    });
    await act(async () => {
      await hook.result.current.refetch();
    });
    expect(hook.result.current.url).toBe("blob:avatar");
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });
  it("shares metadata, image requests and object URLs between multiple service views", async () => {
    const first = renderHook(() => useBotAvatar("service-1"), { wrapper }),
      second = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(first.result.current.url).toBe("blob:avatar"));
    await waitFor(() => expect(second.result.current.url).toBe("blob:avatar"));
    expect(get).toHaveBeenCalledTimes(2);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    first.unmount();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    second.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:avatar");
  });
  it("uses a selected file reference without sending a token from the browser", async () => {
    act(() =>
      useBotIdentitySelection
        .getState()
        .select(7, "service-1", { source: "file", key: "TOKEN" }),
    );
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(hook.result.current.url).toBe("blob:avatar"));
    expect(get).toHaveBeenCalledWith(
      "/services/service-1/bot-identity",
      expect.objectContaining({ params: { source: "file", key: "TOKEN" } }),
    );
    expect(JSON.stringify(useBotIdentitySelection.getState().byAccount)).toBe(
      '{"7":{"service-1":{"source":"file","key":"TOKEN"}}}',
    );
  });
  it("starts a fresh request under another account and does not retain the previous avatar", async () => {
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(hook.result.current.url).toBe("blob:avatar"));
    get.mockImplementation(() => new Promise(() => {}));
    act(() =>
      useAuthStore.setState({
        user: { id: 8 } as NonNullable<
          ReturnType<typeof useAuthStore.getState>["user"]
        >,
      }),
    );
    expect(hook.result.current.url).toBe("");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:avatar");
    await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
  });
  it("does not borrow a previous session avatar when the same account signs in again", async () => {
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(hook.result.current.url).toBe("blob:avatar"));
    get.mockImplementation(() => new Promise(() => {}));
    act(() => useAuthStore.setState({ sessionVersion: 2 }));
    expect(hook.result.current.url).toBe("");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:avatar");
    await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
  });
  it("keeps the fallback during cold pending and requests the avatar after the two-second poll", async () => {
    vi.useFakeTimers();
    const blob = new Blob(["image"], { type: "image/png" });
    get.mockResolvedValueOnce({
      data: { status: "PENDING", avatarVersion: null, refreshing: true },
    });
    get.mockImplementation((path: string) =>
      Promise.resolve({
        data: path.endsWith("/avatar")
          ? blob
          : {
              status: "READY",
              avatarVersion: "new",
              observedAt: new Date().toISOString(),
            },
      }),
    );
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(hook.result.current.url).toBe("");
    expect(hook.result.current.data?.refreshing).toBe(true);
    expect(get).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(hook.result.current.url).toBe("blob:avatar");
    expect(get).toHaveBeenCalledTimes(3);
  });
  it("stops the fast pending poll after an unsupported endpoint response", async () => {
    vi.useFakeTimers();
    get.mockResolvedValueOnce({
      data: { status: "PENDING", avatarVersion: null, refreshing: true },
    });
    get.mockRejectedValue({ response: { status: 404 } });
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(hook.result.current.data).toBeUndefined();
    expect(hook.result.current.url).toBe("");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(get).toHaveBeenCalledTimes(2);
  });
  it("expires a last good avatar during a transport outage even if the stale query is never refreshed", async () => {
    const observedAt = Date.now();
    get.mockResolvedValueOnce({
      data: {
        status: "READY",
        avatarVersion: "v1",
        observedAt: new Date(observedAt).toISOString(),
      },
    });
    const hook = renderHook(() => useBotAvatar("service-1"), { wrapper });
    await waitFor(() => expect(hook.result.current.url).toBe("blob:avatar"));
    vi.useFakeTimers();
    get.mockRejectedValue(new Error("offline"));
    await act(async () => {
      await hook.result.current.refetch();
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(hook.result.current.url).toBe("blob:avatar");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 60_000);
    });
    expect(hook.result.current.url).toBe("");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:avatar");
  });
});
