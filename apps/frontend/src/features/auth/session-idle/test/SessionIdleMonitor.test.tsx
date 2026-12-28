// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionIdleMonitor } from "../SessionIdleMonitor";
const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  touch: vi.fn(),
  expire: vi.fn(),
  post: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/api/client", () => ({ api: { post: mocks.post } }));
vi.mock("../../model/expireSession", () => ({ expireSession: mocks.expire }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: Object.assign(
    (select: (state: unknown) => unknown) =>
      select({ user: { id: 42 }, sessionVersion: 0 }),
    { getState: () => ({ user: { id: 42 }, sessionVersion: 0 }) },
  ),
}));
vi.mock("../sessionIdle.api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../sessionIdle.api")>()),
  loadSessionIdle: mocks.load,
  touchSessionIdle: mocks.touch,
}));
const initial = Date.UTC(2026, 10, 19, 12);
let lastActivity = initial - 14 * 60000 - 1000;
function policy(lastActivity = initial - 14 * 60000 - 1000) {
  return {
    minutes: 15,
    lastActivityAt: new Date(lastActivity).toISOString(),
    serverTime: new Date().toISOString(),
    expiresAt: new Date(initial + 86400000).toISOString(),
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(initial);
  vi.clearAllMocks();
  lastActivity = initial - 14 * 60000 - 1000;
  mocks.load.mockImplementation(async () => policy(lastActivity));
  mocks.post.mockResolvedValue({});
  mocks.touch.mockImplementation(async () => {
    lastActivity = Date.now();
    return policy(lastActivity);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
async function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SessionIdleMonitor />
    </QueryClientProvider>,
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  return client;
}
it("warns and signs out without background requests extending activity", async () => {
  const client = await mount();
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(mocks.touch).not.toHaveBeenCalled();
  expect(mocks.expire).toHaveBeenCalledOnce();
  expect(mocks.post).toHaveBeenCalledWith("/auth/logout");
  client.clear();
});
it("extends the session when the user chooses to stay", async () => {
  const client = await mount();
  fireEvent.click(screen.getByRole("button", { name: "profile.idle.stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(mocks.touch).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(mocks.expire).not.toHaveBeenCalled();
  client.clear();
});
it("accepts confirmed activity from another tab without sending another heartbeat", async () => {
  const client = await mount();
  fireEvent(
    window,
    new StorageEvent("storage", {
      key: "tyravex:session-activity:42",
      newValue: JSON.stringify({
        policy: policy(Date.now()),
        sentAt: Date.now(),
      }),
    }),
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(mocks.touch).not.toHaveBeenCalled();
  expect(mocks.expire).not.toHaveBeenCalled();
  client.clear();
});
it("does not sign out while an extension accepted before the deadline is awaiting its response", async () => {
  const client = await mount();
  let release!: () => void;
  mocks.touch.mockImplementationOnce(() => {
    lastActivity = Date.now();
    return new Promise((resolve) => {
      release = () => resolve(policy(lastActivity));
    });
  });
  fireEvent.click(screen.getByRole("button", { name: "profile.idle.stay" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(58000);
  });
  expect(mocks.expire).not.toHaveBeenCalled();
  await act(async () => {
    release();
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(mocks.expire).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  client.clear();
});
