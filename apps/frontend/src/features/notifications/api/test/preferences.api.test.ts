import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultNotificationPreferences } from "@shared/types";
import {
  getNotificationPreferences,
  getServiceNotificationPreferences,
  saveNotificationPreferences,
  saveServiceNotificationPreferences,
} from "../preferences.api";
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
beforeEach(() => vi.clearAllMocks());

describe("Notification preferences HTTP contract", () => {
  it("normalizes legacy responses without sharing mutable defaults and retains boolean update compatibility", async () => {
    mocks.get.mockResolvedValue({ data: { showSuccess: false } });
    const first = await getNotificationPreferences();
    first.categories.SERVICE = false;
    const second = await getNotificationPreferences();
    expect(second).toEqual({
      ...createDefaultNotificationPreferences(),
      showSuccess: false,
    });
    mocks.patch.mockResolvedValue({ data: { showSuccess: true } });
    await saveNotificationPreferences(true);
    expect(mocks.patch).toHaveBeenCalledWith(
      "/notifications/preferences",
      { showSuccess: true },
      { signal: undefined },
    );
  });

  it("passes the abort signal and CAS token through scoped read/write requests", async () => {
    const signal = new AbortController().signal;
    const response = {
      serviceId: "svc/a",
      inherit: true,
      preferences: null,
      version: 3,
      resolved: createDefaultNotificationPreferences(),
    };
    mocks.get.mockResolvedValue({ data: response });
    mocks.patch.mockResolvedValue({ data: response });
    expect(await getServiceNotificationPreferences("svc/a", signal)).toEqual(
      response,
    );
    expect(mocks.get).toHaveBeenCalledWith(
      "/services/svc%2Fa/notification-preferences",
      { signal },
    );
    await saveServiceNotificationPreferences(
      "svc/a",
      { inherit: true, expectedVersion: 3 },
      signal,
    );
    expect(mocks.patch).toHaveBeenCalledWith(
      "/services/svc%2Fa/notification-preferences",
      { inherit: true, expectedVersion: 3 },
      { signal },
    );
  });

  it("rejects malformed account responses instead of silently publishing guessed preferences", async () => {
    mocks.get.mockResolvedValue({ data: { showSuccess: "false" } });
    await expect(getNotificationPreferences()).rejects.toThrow(
      "Invalid notification preferences",
    );
  });
});
