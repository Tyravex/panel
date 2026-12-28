// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_PANEL_BRANDING } from "@shared/types";
import { PANEL_BRANDING_QUERY_KEY } from "@/shared/branding/branding";
import { useBrandingSettings } from "../useBrandingSettings";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  upload: vi.fn(),
  save: vi.fn(),
  restore: vi.fn(),
  auth: {
    user: { id: 7, permissions: ["settings:manage"] },
    sessionVersion: 0,
  },
}));
vi.mock("../../api/brandingSettings.api", () => ({
  brandingSettingsApi: mocks,
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: Object.assign(
    (select: (state: typeof mocks.auth) => unknown) => select(mocks.auth),
    { getState: () => mocks.auth },
  ),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    ...renderHook(() => useBrandingSettings(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
    client,
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth = {
    user: { id: 7, permissions: ["settings:manage"] },
    sessionVersion: 0,
  };
  mocks.get.mockResolvedValue(DEFAULT_PANEL_BRANDING);
  mocks.upload.mockResolvedValue("a".repeat(64));
  mocks.save.mockResolvedValue({
    ...DEFAULT_PANEL_BRANDING,
    panelName: "New name",
  });
});
afterEach(cleanup);

it.each(["account", "session"])(
  "stops the upload/save chain after an %s transition",
  async (transition) => {
    const upload = deferred<string>();
    mocks.upload.mockReturnValueOnce(upload.promise);
    const view = mount();
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    act(() => {
      view.result.current.selectImage(
        "logo",
        new File(["logo"], "logo.png", { type: "image/png" }),
      );
      view.result.current.selectImage(
        "icon",
        new File(["icon"], "icon.png", { type: "image/png" }),
      );
    });
    let saving!: Promise<void>;
    act(() => {
      saving = view.result.current.save();
    });
    if (transition === "account") mocks.auth.user.id = 8;
    else mocks.auth.sessionVersion += 1;
    // The promise can settle before React runs cleanup: the store snapshot must still stop it.
    await act(async () => {
      upload.resolve("a".repeat(64));
      await saving;
    });
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(view.client.getQueryData(PANEL_BRANDING_QUERY_KEY)).toBeUndefined();
    view.rerender();
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(view.result.current.images.logo).toBeUndefined();
    expect(view.result.current.dirty).toBe(false);
  },
);

it("aborts an upload on unmount and never continues to PATCH", async () => {
  const upload = deferred<string>();
  mocks.upload.mockReturnValueOnce(upload.promise);
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() =>
    view.result.current.selectImage(
      "logo",
      new File(["logo"], "logo.png", { type: "image/png" }),
    ),
  );
  let saving!: Promise<void>;
  act(() => {
    saving = view.result.current.save();
  });
  const signal = mocks.upload.mock.calls[0][2] as AbortSignal;
  view.unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => {
    upload.resolve("a".repeat(64));
    await saving;
  });
  expect(mocks.save).not.toHaveBeenCalled();
});

it("does not publish a late PATCH response into the branding cache of a new session", async () => {
  const save = deferred<typeof DEFAULT_PANEL_BRANDING>();
  mocks.save.mockReturnValueOnce(save.promise);
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.setName("New name"));
  let saving!: Promise<void>;
  act(() => {
    saving = view.result.current.save();
  });
  await waitFor(() => expect(mocks.save).toHaveBeenCalledOnce());
  const signal = mocks.save.mock.calls[0][1] as AbortSignal;
  mocks.auth.sessionVersion += 1;
  view.rerender();
  expect(signal.aborted).toBe(true);
  view.client.setQueryData(PANEL_BRANDING_QUERY_KEY, {
    ...DEFAULT_PANEL_BRANDING,
    panelName: "Current account",
  });
  await act(async () => {
    save.resolve({ ...DEFAULT_PANEL_BRANDING, panelName: "Old response" });
    await saving;
  });
  expect(view.client.getQueryData(PANEL_BRANDING_QUERY_KEY)).toMatchObject({
    panelName: "Current account",
  });
  expect(view.result.current.saved).toBe(false);
});

it("keeps the original CAS value and publishes a successful save for the same session", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.setName("New name"));
  await act(async () => {
    await view.result.current.save();
  });
  expect(mocks.save).toHaveBeenCalledWith(
    expect.objectContaining({
      panelName: "New name",
      expectedUpdatedAt: DEFAULT_PANEL_BRANDING.updatedAt,
    }),
    expect.any(AbortSignal),
  );
  expect(view.client.getQueryData(PANEL_BRANDING_QUERY_KEY)).toMatchObject({
    panelName: "New name",
  });
  expect(view.result.current.saved).toBe(true);
  expect(view.result.current.dirty).toBe(false);
});

it("keeps clearing an already-default image pristine", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.selectImage("logo", null));
  expect(view.result.current.dirty).toBe(false);
  await act(async () => {
    await view.result.current.save();
  });
  expect(mocks.save).not.toHaveBeenCalled();
});

it("ignores a previous account's delayed initial response", async () => {
  const get = deferred<typeof DEFAULT_PANEL_BRANDING>();
  mocks.get.mockReturnValueOnce(get.promise).mockResolvedValueOnce({
    ...DEFAULT_PANEL_BRANDING,
    panelName: "Account B",
  });
  const view = mount();
  const signal = mocks.get.mock.calls[0][0] as AbortSignal;
  mocks.auth.user.id = 8;
  view.rerender();
  expect(signal.aborted).toBe(true);
  await waitFor(() => expect(view.result.current.name).toBe("Account B"));
  await act(async () => {
    get.resolve({ ...DEFAULT_PANEL_BRANDING, panelName: "Stale account A" });
  });
  expect(view.result.current.name).toBe("Account B");
});

it("rechecks the session after awaiting query cancellation", async () => {
  const cancelled = deferred<void>();
  const view = mount();
  vi.spyOn(view.client, "cancelQueries").mockReturnValueOnce(cancelled.promise);
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.setName("New name"));
  let saving!: Promise<void>;
  act(() => {
    saving = view.result.current.save();
  });
  await waitFor(() => expect(view.client.cancelQueries).toHaveBeenCalled());
  mocks.auth.sessionVersion += 1;
  await act(async () => {
    cancelled.resolve();
    await saving;
  });
  expect(view.client.getQueryData(PANEL_BRANDING_QUERY_KEY)).toBeUndefined();
});

it("does not start PATCH after management permission is revoked mid-upload", async () => {
  const upload = deferred<string>();
  mocks.upload.mockReturnValueOnce(upload.promise);
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() =>
    view.result.current.selectImage(
      "logo",
      new File(["logo"], "logo.png", { type: "image/png" }),
    ),
  );
  let saving!: Promise<void>;
  act(() => {
    saving = view.result.current.save();
  });
  mocks.auth.user.permissions = [];
  await act(async () => {
    upload.resolve("a".repeat(64));
    await saving;
  });
  expect(mocks.save).not.toHaveBeenCalled();
  expect(view.result.current.busy).toBe(false);
});

it("keeps selected files while loading and reviewing a concurrent revision", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  const file = new File(["local"], "logo.png", { type: "image/png" });
  act(() => {
    view.result.current.selectImage("logo", file);
    view.result.current.setName("Local");
  });
  mocks.get.mockResolvedValueOnce({
    ...DEFAULT_PANEL_BRANDING,
    panelName: "Remote",
    shortName: "Remote short",
    logoHash: "b".repeat(64),
    updatedAt: "2026-12-18T12:00:00.000Z",
  });
  await act(async () => {
    await view.result.current.reloadConflict();
  });
  expect(view.result.current.images.logo).toBe(file);
  expect(view.result.current.name).toBe("Local");
  act(() => view.result.current.acceptConflict({}));
  expect(view.result.current.remote).not.toBeNull();
  act(() =>
    view.result.current.acceptConflict({ name: "local", logo: "local" }),
  );
  expect(view.result.current.images.logo).toBe(file);
  expect(view.result.current.shortName).toBe("Remote short");
  expect(mocks.save).not.toHaveBeenCalled();
  expect(view.result.current.baseline?.updatedAt).toBe(
    "2026-12-18T12:00:00.000Z",
  );
});

it("ignores a previous session's delayed conflict response", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  const pending = deferred<typeof DEFAULT_PANEL_BRANDING>();
  mocks.get.mockReturnValueOnce(pending.promise);
  let loading!: Promise<void>;
  act(() => {
    loading = view.result.current.reloadConflict();
  });
  mocks.auth.sessionVersion += 1;
  await act(async () => {
    pending.resolve({
      ...DEFAULT_PANEL_BRANDING,
      panelName: "Previous session",
    });
    await loading;
  });
  expect(view.result.current.remote).toBeNull();
});

it("refuses to restore over an unsaved draft even outside the UI", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  act(() => view.result.current.setName("Unsaved"));
  await act(async () => {
    expect(await view.result.current.restoreRevision("history-id")).toBe(false);
  });
  expect(mocks.restore).not.toHaveBeenCalled();
  expect(view.result.current.name).toBe("Unsaved");
});

it("does not publish another account's delayed restoration to the global cache", async () => {
  const view = mount();
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  const pending = deferred<typeof DEFAULT_PANEL_BRANDING>();
  mocks.restore.mockReturnValueOnce(pending.promise);
  let restoring!: Promise<boolean>;
  act(() => {
    restoring = view.result.current.restoreRevision("history-id");
  });
  mocks.auth.user.id = 8;
  await act(async () => {
    pending.resolve({
      ...DEFAULT_PANEL_BRANDING,
      panelName: "Earlier branding",
    });
    expect(await restoring).toBe(false);
  });
  expect(view.client.getQueryData(PANEL_BRANDING_QUERY_KEY)).toBeUndefined();
});
