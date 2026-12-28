// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { useNotificationStore } from "../../model/notifications.store";
import { useNotifications } from "../useNotifications";
import { useNotificationPreferencesStore } from "../../model/notificationPreferences.store";
import { getNotificationSummary } from "../../api/summary.api";
import { getNotificationPreferences } from "../../api/preferences.api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  read: vi.fn(),
  all: vi.fn(),
  batch: vi.fn(),
  io: vi.fn(),
}));
vi.mock("../../api/notifications.api", () => ({
  getNotifications: mocks.get,
  markAsRead: mocks.read,
  markAllAsRead: mocks.all,
  markNotificationBatch: mocks.batch,
}));
vi.mock("@/shared/api/client", () => ({
  api: { defaults: { baseURL: "http://localhost:3000" } },
}));
vi.mock("socket.io-client", () => ({ io: mocks.io }));
vi.mock("../../api/preferences.api", () => ({
  getNotificationPreferences: vi.fn().mockResolvedValue({ showSuccess: true }),
}));
vi.mock("../../api/summary.api", () => ({
  getNotificationSummary: vi
    .fn()
    .mockResolvedValue({ personal: { unread: 2 }, administrative: null }),
}));
let sockets: {
  handlers: Map<string, (...args: unknown[]) => void>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  removeAllListeners: ReturnType<typeof vi.fn>;
}[];
const message = {
  id: 1,
  content: "Private A",
  createdAt: "2026-11-17T09:00:00.000Z",
  read: false,
};
const other = { ...message, id: 2, content: "Private B" };

beforeEach(() => {
  vi.clearAllMocks();
  sockets = [];
  useAuthStore.setState({ user: { id: 7 } as User, sessionVersion: 0 });
  useNotificationStore.getState().reset(null);
  useNotificationPreferencesStore.setState({
    ownerKey: null,
    showSuccess: true,
    revision: 0,
    preferences: null,
  });
  mocks.get.mockResolvedValue([message]);
  mocks.read.mockResolvedValue(undefined);
  mocks.all.mockResolvedValue(undefined);
  mocks.io.mockImplementation(() => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const socket = {
      handlers,
      connect: vi.fn(),
      disconnect: vi.fn(),
      removeAllListeners: vi.fn(),
      on: (name: string, handler: (...args: unknown[]) => void) => {
        handlers.set(name, handler);
      },
    };
    sockets.push(socket);
    return socket;
  });
});

it("marks only the visible scope with occurrence compare-and-swap and preserves a concurrent repeat", async () => {
  const first = { ...message, occurrences: 1 };
  mocks.get.mockResolvedValue([first, other]);
  let acknowledge!: (ids: number[]) => void;
  mocks.batch.mockReturnValue(
    new Promise<number[]>((resolve) => {
      acknowledge = resolve;
    }),
  );
  const hook = renderHook(useNotifications);
  await waitFor(() =>
    expect(hook.result.current.notifications).toHaveLength(2),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = hook.result.current.markAllAsReadHandler([1]);
  });
  expect(mocks.batch).toHaveBeenCalledWith([{ id: 1, occurrences: 1 }]);
  expect(mocks.all).not.toHaveBeenCalled();
  const repeated = {
    ...first,
    occurrences: 2,
    lastOccurredAt: "2026-12-18T11:00:00Z",
  };
  act(() => sockets[0].handlers.get("notification")?.(repeated));
  mocks.get.mockResolvedValue([repeated, other]);
  await act(async () => {
    acknowledge([1]);
    await pending;
  });
  expect(
    hook.result.current.notifications.find((item) => item.id === 1)?.read,
  ).toBe(false);
  expect(
    hook.result.current.notifications.find((item) => item.id === 2)?.read,
  ).toBe(false);
});

it("emits live delivery only for a new occurrence rather than every reconnect replay", async () => {
  mocks.get.mockResolvedValue([]);
  const listener = vi.fn();
  window.addEventListener("tyravex:notification", listener);
  try {
    renderHook(useNotifications);
    await waitFor(() =>
      expect(useNotificationPreferencesStore.getState().ownerKey).toBe("7:0"),
    );
    act(() => {
      sockets[0].handlers.get("notification")?.({ ...message, occurrences: 1 });
      sockets[0].handlers.get("notification")?.({ ...message, occurrences: 1 });
      sockets[0].handlers.get("notification")?.({ ...message, occurrences: 2 });
    });
    expect(listener).toHaveBeenCalledTimes(2);
  } finally {
    window.removeEventListener("tyravex:notification", listener);
  }
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
  useNotificationStore.getState().reset(null);
});

it("merges socket arrivals during loading and refreshes after reconnect", async () => {
  let resolve!: (value: (typeof message)[]) => void;
  mocks.get.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const hook = renderHook(useNotifications);
  act(() => sockets[0].handlers.get("notification")?.(other));
  await act(async () => {
    resolve([message]);
  });
  expect(hook.result.current.notifications).toHaveLength(2);
  mocks.get.mockResolvedValue([{ ...message, read: true }, other]);
  act(() => sockets[0].handlers.get("connect")?.());
  await waitFor(() =>
    expect(
      hook.result.current.notifications.find((item) => item.id === 1)?.read,
    ).toBe(true),
  );
  expect(hook.result.current.connection).toBe("live");
});

it("discards late requests and socket events after switching accounts or logging out", async () => {
  let resolve!: (value: (typeof message)[]) => void;
  mocks.get
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    )
    .mockResolvedValueOnce([other]);
  const hook = renderHook(useNotifications);
  act(() => useAuthStore.setState({ user: { id: 8 } as User }));
  await waitFor(() =>
    expect(hook.result.current.notifications[0]?.content).toBe("Private B"),
  );
  await act(async () => {
    resolve([message]);
    sockets[0].handlers.get("notification")?.(message);
  });
  expect(hook.result.current.notifications.map((item) => item.content)).toEqual(
    ["Private B"],
  );
  act(() => useAuthStore.getState().logout());
  expect(useNotificationStore.getState().notifications).toEqual([]);
  expect(hook.result.current.notifications).toEqual([]);
  expect(sockets[0].disconnect).toHaveBeenCalled();
});

it("keeps unread status when the read request fails and reports an actionable error", async () => {
  mocks.read.mockRejectedValue(new Error("Offline"));
  const hook = renderHook(useNotifications);
  await waitFor(() =>
    expect(hook.result.current.notifications).toHaveLength(1),
  );
  await act(async () => {
    await hook.result.current.markAsReadHandler(1);
  });
  expect(hook.result.current.notifications[0].read).toBe(false);
  expect(hook.result.current.error).toBe("read");
  expect(hook.result.current.pendingIds).toEqual([]);
});

it("marks a captured batch only after acknowledgement and retains later unread arrivals", async () => {
  let acknowledge!: () => void;
  mocks.all.mockReturnValue(
    new Promise<void>((resolve) => {
      acknowledge = resolve;
    }),
  );
  const hook = renderHook(useNotifications);
  await waitFor(() =>
    expect(hook.result.current.notifications).toHaveLength(1),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = hook.result.current.markAllAsReadHandler();
  });
  expect(hook.result.current.notifications[0].read).toBe(false);
  act(() => sockets[0].handlers.get("notification")?.(other));
  mocks.get.mockResolvedValue([{ ...message, read: true }, other]);
  await act(async () => {
    acknowledge();
    await pending;
  });
  expect(
    hook.result.current.notifications.find((item) => item.id === 1)?.read,
  ).toBe(true);
  expect(
    hook.result.current.notifications.find((item) => item.id === 2)?.read,
  ).toBe(false);
});

it("reports initial loading failures and allows an explicit retry", async () => {
  mocks.get.mockRejectedValueOnce(new Error("Offline"));
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.error).toBe("load"));
  await act(async () => {
    await hook.result.current.refresh();
  });
  expect(hook.result.current.error).toBeNull();
  expect(hook.result.current.notifications).toHaveLength(1);
});

it("hides successes when disabled while retaining errors and full stored history", async () => {
  const success = {
    ...message,
    id: 10,
    content: "Service schedule BACKUP: COMPLETED (service-1).",
  };
  const failure = {
    ...message,
    id: 11,
    content: "Service schedule BACKUP: FAILED (service-1).",
  };
  mocks.get.mockResolvedValue([success, failure]);
  const hook = renderHook(useNotifications);
  await waitFor(() =>
    expect(hook.result.current.notifications).toHaveLength(2),
  );
  act(() =>
    useNotificationPreferencesStore.setState((state) => ({
      ownerKey: "7:0",
      showSuccess: false,
      revision: state.revision + 1,
    })),
  );
  expect(hook.result.current.notifications.map((item) => item.id)).toEqual([
    11,
  ]);
  expect(useNotificationStore.getState().notifications).toHaveLength(2);
});

it("keeps error notifications available when preference loading fails", async () => {
  vi.mocked(getNotificationPreferences).mockRejectedValueOnce(
    new Error("Preferences unavailable"),
  );
  mocks.get.mockResolvedValue([
    { ...message, content: "Service schedule BACKUP: FAILED (service-1)." },
  ]);
  const hook = renderHook(useNotifications);
  await waitFor(() =>
    expect(hook.result.current.notifications).toHaveLength(1),
  );
  expect(hook.result.current.error).toBe("load");
});

it("bridges owned live notifications to feature refresh and ignores a logged-out socket", async () => {
  const received = vi.fn();
  window.addEventListener("tyravex:notification", received);
  try {
    const hook = renderHook(useNotifications);
    await waitFor(() =>
      expect(hook.result.current.notifications).toHaveLength(1),
    );
    act(() => sockets[0].handlers.get("notification")?.(other));
    expect(received).toHaveBeenCalledTimes(1);
    expect(received.mock.calls[0][0].detail).toEqual(other);
    act(() => useAuthStore.getState().logout());
    act(() => sockets[0].handlers.get("notification")?.(message));
    expect(received).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener("tyravex:notification", received);
  }
});

it("switches panel scope on the existing socket without clearing confirmed counts or marking read", async () => {
  useAuthStore.setState({
    user: { id: 7, permissions: ["node:read"] } as User,
  });
  vi.mocked(getNotificationSummary).mockResolvedValue({
    personal: { unread: 2 },
    administrative: {
      unread: 120,
      errorUnread: 118,
      criticalUnread: 2,
      importantUnread: 120,
    },
  });
  const hook = renderHook(
    ({ audience }: { audience: "PERSONAL" | "ADMIN" }) =>
      useNotifications(audience),
    { initialProps: { audience: "PERSONAL" as "PERSONAL" | "ADMIN" } },
  );
  await waitFor(() => expect(hook.result.current.unread).toBe(2));
  mocks.get.mockResolvedValue([
    {
      ...message,
      audience: "ADMIN",
      eventKey: "nodeOffline",
      severity: "critical",
      category: "INFRASTRUCTURE",
    },
  ]);
  hook.rerender({ audience: "ADMIN" });
  await waitFor(() => expect(hook.result.current.unread).toBe(120));
  expect(mocks.io).toHaveBeenCalledTimes(1);
  expect(mocks.read).not.toHaveBeenCalled();
  expect(mocks.batch).not.toHaveBeenCalled();
  expect(mocks.get).toHaveBeenLastCalledWith(expect.anything(), "ADMIN");
  expect(
    hook.result.current.notifications.every((row) => row.audience === "ADMIN"),
  ).toBe(true);
});
it.each([false, true])(
  "keeps a new read operation pending when an older scope finishes (return to personal: %s)",
  async (returnToPersonal) => {
    useAuthStore.setState({
      user: { id: 7, permissions: ["node:read"] } as User,
    });
    vi.mocked(getNotificationSummary).mockResolvedValue({
      personal: { unread: 1 },
      administrative: {
        unread: 1,
        errorUnread: 1,
        criticalUnread: 0,
        importantUnread: 1,
      },
    });
    const administrative = {
      ...other,
      audience: "ADMIN",
      eventKey: "nodeOffline",
      severity: "error",
      category: "INFRASTRUCTURE",
    };
    mocks.get.mockImplementation((_signal, audience) =>
      Promise.resolve(audience === "ADMIN" ? [administrative] : [message]),
    );
    let rejectOld!: (reason: Error) => void;
    let finishNew!: (ids: number[]) => void;
    mocks.batch
      .mockImplementationOnce(
        () =>
          new Promise<number[]>((_resolve, reject) => {
            rejectOld = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<number[]>((resolve) => {
            finishNew = resolve;
          }),
      );
    const hook = renderHook(
      ({ audience }: { audience: "PERSONAL" | "ADMIN" }) =>
        useNotifications(audience),
      { initialProps: { audience: "PERSONAL" as "PERSONAL" | "ADMIN" } },
    );
    await waitFor(() =>
      expect(hook.result.current.notifications).toHaveLength(1),
    );
    let oldRequest!: Promise<void>;
    act(() => {
      oldRequest = hook.result.current.markAllAsReadHandler();
    });
    hook.rerender({ audience: "ADMIN" });
    await waitFor(() =>
      expect(hook.result.current.notifications[0]?.id).toBe(2),
    );
    if (returnToPersonal) {
      hook.rerender({ audience: "PERSONAL" });
      await waitFor(() =>
        expect(hook.result.current.notifications[0]?.id).toBe(1),
      );
    }
    let newRequest!: Promise<void>;
    act(() => {
      newRequest = hook.result.current.markAllAsReadHandler();
    });
    expect(hook.result.current.markingAll).toBe(true);
    await act(async () => {
      rejectOld(new Error("Old request failed"));
      await oldRequest;
    });
    const pending = hook.result.current.markingAll;
    const error = hook.result.current.error;
    await act(async () => {
      finishNew([]);
      await newRequest;
    });
    expect(pending).toBe(true);
    expect(error).toBeNull();
    expect(hook.result.current.markingAll).toBe(false);
  },
);
it.each(["permissions", "remount"])(
  "ignores a delayed read receipt after the notification context changes through %s",
  async (change) => {
    mocks.get.mockResolvedValue([{ ...message, occurrences: 1 }]);
    let finishOld!: (ids: number[]) => void;
    mocks.batch.mockImplementationOnce(
      () =>
        new Promise<number[]>((resolve) => {
          finishOld = resolve;
        }),
    );
    let hook = renderHook(useNotifications);
    await waitFor(() =>
      expect(hook.result.current.notifications).toHaveLength(1),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = hook.result.current.markAsReadHandler(1);
    });
    expect(hook.result.current.pendingIds).toEqual([1]);
    if (change === "permissions") {
      act(() =>
        useAuthStore.setState({
          user: { id: 7, permissions: ["node:read"] } as User,
        }),
      );
    } else {
      hook.unmount();
      hook = renderHook(useNotifications);
    }
    await waitFor(() =>
      expect(hook.result.current.notifications).toHaveLength(1),
    );
    expect(hook.result.current.pendingIds).toEqual([]);
    const readsBeforeCompletion = mocks.get.mock.calls.length;
    await act(async () => {
      finishOld([1]);
      await pending;
    });
    expect(hook.result.current.notifications[0]?.read).toBe(false);
    expect(mocks.get.mock.calls.length).toBe(readsBeforeCompletion);
  },
);
it("preserves authoritative summary while offline and rejects a failed refresh instead of displaying zero", async () => {
  vi.mocked(getNotificationSummary).mockResolvedValue({
    personal: { unread: 2 },
    administrative: null,
  });
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.unread).toBe(2));
  act(() => sockets[0].handlers.get("disconnect")?.());
  expect(hook.result.current.unread).toBe(2);
  expect(hook.result.current.summaryStale).toBe(true);
  vi.mocked(getNotificationSummary).mockRejectedValueOnce(Error("Offline"));
  await act(async () => {
    await hook.result.current.refresh();
  });
  expect(hook.result.current.unread).toBe(2);
  expect(hook.result.current.summaryStale).toBe(true);
});
it("invalidates an administrative snapshot immediately when account permissions are revoked", async () => {
  useAuthStore.setState({
    user: { id: 7, permissions: ["node:read"] } as User,
  });
  vi.mocked(getNotificationSummary).mockResolvedValue({
    personal: { unread: 2 },
    administrative: {
      unread: 1,
      errorUnread: 1,
      criticalUnread: 0,
      importantUnread: 1,
    },
  });
  const hook = renderHook(() => useNotifications("ADMIN"));
  await waitFor(() => expect(hook.result.current.unread).toBe(1));
  act(() =>
    useAuthStore.setState({
      user: { ...useAuthStore.getState().user!, permissions: [] },
    }),
  );
  expect(hook.result.current.unread).toBeNull();
  expect(hook.result.current.summary).toBeNull();
});

it("reconciles cross-tab hints without transmitting counts or reconnecting the socket", async () => {
  let channel!: {
    onmessage: ((event: MessageEvent) => void) | null;
    postMessage: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  };
  class Channel {
    static current: Channel;
    onmessage: ((event: MessageEvent) => void) | null = null;
    postMessage = vi.fn();
    close = vi.fn();
    constructor() {
      Channel.current = this;
    }
  }
  vi.stubGlobal("BroadcastChannel", Channel);
  try {
    vi.mocked(getNotificationSummary).mockResolvedValue({
      personal: { unread: 2 },
      administrative: null,
    });
    const hook = renderHook(useNotifications);
    await waitFor(() => expect(hook.result.current.unread).toBe(2));
    channel = Channel.current;
    vi.mocked(getNotificationSummary).mockResolvedValue({
      personal: { unread: 1 },
      administrative: null,
    });
    act(() => channel.onmessage?.({ data: "changed" } as MessageEvent));
    await waitFor(() => expect(hook.result.current.unread).toBe(1));
    expect(mocks.io).toHaveBeenCalledTimes(1);
    expect(channel.postMessage).not.toHaveBeenCalled();
    act(() => window.dispatchEvent(new Event("tyravex:notification-refresh")));
    expect(channel.postMessage).toHaveBeenCalledWith("changed");
    hook.unmount();
    expect(channel.close).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("clears private snapshots when the server rejects the session rather than treating it as a network outage", async () => {
  vi.mocked(getNotificationSummary).mockResolvedValue({
    personal: { unread: 2 },
    administrative: null,
  });
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.unread).toBe(2));
  act(() => sockets[0].handlers.get("disconnect")?.("io server disconnect"));
  expect(hook.result.current.unread).toBeNull();
  expect(hook.result.current.notifications).toEqual([]);
  expect(hook.result.current.connection).toBe("offline");
});
