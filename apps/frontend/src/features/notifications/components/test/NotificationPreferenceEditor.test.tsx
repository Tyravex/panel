// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { createDefaultNotificationPreferences } from "@shared/types";
import { NotificationSettings } from "../NotificationSettings";
import { ServiceNotificationSettings } from "../ServiceNotificationSettings";
import { useNotificationPreferencesStore } from "../../model/notificationPreferences.store";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  serviceGet: vi.fn(),
  serviceSave: vi.fn(),
  markSaved: vi.fn(),
  dirty: false,
  state: { user: { id: 7, permissions: [] as string[] }, sessionVersion: 0 },
}));
vi.mock("../../api/preferences.api", () => ({
  getNotificationPreferences: mocks.get,
  saveNotificationPreferences: mocks.save,
  getServiceNotificationPreferences: mocks.serviceGet,
  saveServiceNotificationPreferences: mocks.serviceSave,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: Object.assign(
    (selector: (value: typeof mocks.state) => unknown) => selector(mocks.state),
    { getState: () => mocks.state },
  ),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: (dirty: boolean) => {
    mocks.dirty = dirty;
    return { markSaved: mocks.markSaved };
  },
}));
const label = (name: string) => `userSettings.notificationPreferences.${name}`;
const tab = (name: string) =>
  fireEvent.click(
    screen.getByRole("button", { name: label(`management.tabs.${name}`) }),
  );
const check = (name: string) =>
  screen.getByRole("checkbox", {
    name: new RegExp(label(name)),
  }) as HTMLInputElement;
const account = () => ({
  ...createDefaultNotificationPreferences(),
  version: 5,
});
const service = (inherit = true) => ({
  serviceId: "svc-a",
  inherit,
  preferences: null,
  resolved: account(),
  version: 9,
});
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dirty = false;
  mocks.state = { user: { id: 7, permissions: [] }, sessionVersion: 0 };
  mocks.get.mockResolvedValue(account());
  mocks.serviceGet.mockResolvedValue(service());
  mocks.save.mockImplementation(async (value) => ({
    ...account(),
    ...value,
    version: 6,
  }));
  mocks.serviceSave.mockImplementation(async (_id, value) => ({
    ...service(value.inherit),
    resolved: { ...account(), ...value },
    version: 10,
  }));
  useNotificationPreferencesStore.setState({
    ownerKey: null,
    showSuccess: true,
    preferences: null,
    revision: 0,
  });
});
afterEach(cleanup);

describe("Personal notification preferences", () => {
  it("can turn off a previously enabled channel when its provider becomes unavailable", async () => {
    const saved = account();
    saved.channels.email = true;
    mocks.get.mockResolvedValue(saved);
    render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", {
      name: new RegExp(label("showSuccess")),
    });
    tab("channels");
    await screen.findByRole("checkbox", {
      name: new RegExp(label("channels.email")),
    });
    expect(check("channels.email").checked).toBe(true);
    expect(check("channels.email").disabled).toBe(false);
    fireEvent.click(check("channels.email"));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText(label("saved"));
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: expect.objectContaining({ email: false }),
      }),
      expect.any(AbortSignal),
    );
  });

  it("edits a local draft, blocks unavailable channels, discards and saves with CAS", async () => {
    render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", {
      name: new RegExp(label("showSuccess")),
    });
    tab("channels");
    await screen.findByRole("checkbox", {
      name: new RegExp(label("channels.email")),
    });
    expect(check("channels.email").disabled).toBe(true);
    expect(check("channels.discord").disabled).toBe(true);
    tab("categories");
    expect(screen.getAllByRole("row")).toHaveLength(8);
    expect(screen.queryByText(label("categories.INFRASTRUCTURE"))).toBeNull();
    tab("channels");
    fireEvent.click(check("channels.sound"));
    expect(mocks.dirty).toBe(true);
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: label("discard") }));
    expect(check("channels.sound").checked).toBe(false);
    expect(mocks.dirty).toBe(false);
    tab("general");
    fireEvent.click(check("showSuccess"));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText(label("saved"));
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ showSuccess: false, expectedVersion: 5 }),
      expect.any(AbortSignal),
    );
    expect(useNotificationPreferencesStore.getState()).toMatchObject({
      ownerKey: "7:0",
      showSuccess: false,
      revision: 1,
      preferences: { version: 6 },
    });
    expect(mocks.dirty).toBe(false);
  });

  it("allows a service-view-only user to override personal delivery without touching account preferences", async () => {
    render(
      <MemoryRouter>
        <ServiceNotificationSettings serviceId="svc-a" />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", { name: new RegExp(label("inherit")) });
    expect(check("showSuccess").disabled).toBe(true);
    fireEvent.click(check("inherit"));
    tab("channels");
    fireEvent.click(check("channels.sound"));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText(label("saved"));
    expect(mocks.serviceSave).toHaveBeenCalledWith(
      "svc-a",
      expect.objectContaining({
        inherit: false,
        expectedVersion: 9,
        channels: expect.objectContaining({ sound: true }),
      }),
      expect.any(AbortSignal),
    );
    expect(mocks.save).not.toHaveBeenCalled();
    expect(useNotificationPreferencesStore.getState().ownerKey).toBeNull();
  });

  it("previews account values when restoring inheritance and sends no stale overrides", async () => {
    mocks.serviceGet.mockResolvedValue({
      ...service(false),
      resolved: { ...account(), showSuccess: false },
    });
    render(
      <MemoryRouter>
        <ServiceNotificationSettings serviceId="svc-a" />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", { name: new RegExp(label("inherit")) });
    expect(check("showSuccess").checked).toBe(false);
    fireEvent.click(check("inherit"));
    expect(check("showSuccess").checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.serviceSave).toHaveBeenCalledWith(
        "svc-a",
        { inherit: true, expectedVersion: 9 },
        expect.any(AbortSignal),
      ),
    );
  });

  it("preserves a conflicting draft until the user explicitly reloads the server values", async () => {
    mocks.save.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409 },
    });
    render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", {
      name: new RegExp(label("showSuccess")),
    });
    fireEvent.click(check("showSuccess"));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await screen.findByText(label("conflict"));
    expect(check("showSuccess").checked).toBe(false);
    expect(mocks.dirty).toBe(true);
    expect(useNotificationPreferencesStore.getState().showSuccess).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: label("reloadDiscard") }),
    );
    await waitFor(() => expect(check("showSuccess").checked).toBe(true));
    expect(mocks.dirty).toBe(false);
  });

  it("aborts an old session save and never publishes its late result into another account", async () => {
    const pending = deferred<ReturnType<typeof account>>();
    mocks.save.mockReturnValue(pending.promise);
    const view = render(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>,
    );
    await screen.findByRole("checkbox", {
      name: new RegExp(label("showSuccess")),
    });
    fireEvent.click(check("showSuccess"));
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    const signal = mocks.save.mock.calls[0][1] as AbortSignal;
    mocks.state = { user: { id: 8, permissions: [] }, sessionVersion: 1 };
    mocks.get.mockResolvedValue({ ...account(), version: 12 });
    view.rerender(
      <MemoryRouter>
        <NotificationSettings />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(useNotificationPreferencesStore.getState().ownerKey).toBe("8:1"),
    );
    expect(signal.aborted).toBe(true);
    await act(async () =>
      pending.resolve({ ...account(), showSuccess: false, version: 6 }),
    );
    expect(useNotificationPreferencesStore.getState()).toMatchObject({
      ownerKey: "8:1",
      showSuccess: true,
      revision: 0,
    });
    expect(screen.queryByText(label("saved"))).toBeNull();
  });
});
