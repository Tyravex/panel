// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDefaultNotificationPreferences } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { useNotificationPreferencesStore } from "../../model/notificationPreferences.store";
import { useNotificationDelivery } from "../useNotificationDelivery";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";

const mocks = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  sound: vi.fn(),
}));
vi.mock("@/shared/ui/toast", () => ({ toast: mocks }));
vi.mock("../../lib/notificationSound", () => ({
  playNotificationSound: mocks.sound,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const message = {
  id: 1,
  content: "Account message",
  read: false,
  createdAt: "2026-12-18T10:00:00Z",
  audience: "PERSONAL",
  category: "ACCOUNT",
  severity: "info",
};
const emit = async (detail = message) =>
  act(async () => {
    window.dispatchEvent(new CustomEvent("tyravex:notification", { detail }));
    await Promise.resolve();
  });
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
  usePrivacyMode.setState({ enabled: false, hideEmails: false });
  vi.clearAllMocks();
  useAuthStore.setState({
    user: { id: 7, permissions: [] } as unknown as User,
    sessionVersion: 0,
  });
  useNotificationPreferencesStore.setState({
    ownerKey: "7:0",
    showSuccess: true,
    revision: 0,
    preferences: createDefaultNotificationPreferences(),
  });
});

it("quiet hours suppress interruptions without changing inbox preferences", async () => {
  renderHook(useNotificationDelivery);
  const prefs = createDefaultNotificationPreferences();
  prefs.quietHours = {
    enabled: true,
    start: "00:00",
    end: "00:00",
    days: [1, 2, 3, 4, 5, 6, 7],
    timeZone: "UTC",
  };
  prefs.channels.sound = true;
  useNotificationPreferencesStore.setState({ preferences: prefs });
  await emit();
  expect(mocks.info).not.toHaveBeenCalled();
  expect(mocks.sound).not.toHaveBeenCalled();
  expect(
    useNotificationPreferencesStore.getState().preferences?.channels.panel,
  ).toBe(true);
});

it.each(["preference", "privacy"])(
  "hides all toast details and resource context through %s",
  async (mode) => {
    renderHook(useNotificationDelivery);
    if (mode === "privacy") usePrivacyMode.setState({ enabled: true });
    else
      useNotificationPreferencesStore.setState({
        preferences: {
          ...createDefaultNotificationPreferences(),
          hideContent: true,
        },
      });
    await emit({
      ...message,
      resourceType: "SERVICE",
      resourceId: "svc-1",
      resourceName: "Private resource",
    } as typeof message);
    expect(mocks.info).toHaveBeenCalledWith(expect.any(String), {
      id: "notification:7:0:1",
    });
  },
);

it("uses service-specific quiet hours and sound preferences sent by the server", async () => {
  renderHook(useNotificationDelivery);
  await emit({
    ...message,
    delivery: {
      panel: true,
      toast: true,
      sound: true,
      options: {
        hideContent: false,
        sound: { tone: "pulse", volume: 80 },
        quietHours: createDefaultNotificationPreferences().quietHours,
      },
    },
  } as typeof message);
  expect(mocks.sound).toHaveBeenCalledWith({ tone: "pulse", volume: 80 });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});

it("delivers an owned live event with a stable toast identifier", async () => {
  renderHook(useNotificationDelivery);
  await emit();
  expect(mocks.info).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ id: "notification:7:0:1" }),
  );
  expect(mocks.sound).not.toHaveBeenCalled();
});

it("respects muted categories and the independent toast channel", async () => {
  renderHook(useNotificationDelivery);
  const preferences = createDefaultNotificationPreferences();
  preferences.categories.ACCOUNT = false;
  useNotificationPreferencesStore.setState({ preferences });
  await emit();
  preferences.categories.ACCOUNT = true;
  preferences.channels.toast = false;
  useNotificationPreferencesStore.setState({ preferences });
  await emit();
  expect(mocks.info).not.toHaveBeenCalled();
});

it("uses resolved service delivery independently of account defaults", async () => {
  renderHook(useNotificationDelivery);
  await emit({
    ...message,
    delivery: { panel: false, toast: false, sound: true },
  } as typeof message);
  expect(mocks.info).not.toHaveBeenCalled();
  expect(mocks.sound).toHaveBeenCalledOnce();
});

it("does not deliver cached events for another account or missing administrative permissions", async () => {
  renderHook(useNotificationDelivery);
  useNotificationPreferencesStore.setState({ ownerKey: "8:0" });
  await emit();
  useNotificationPreferencesStore.setState({ ownerKey: "7:0" });
  await emit({
    ...message,
    audience: "ADMIN",
    category: "INFRASTRUCTURE",
    eventKey: "nodeOffline",
    resourceType: "NODE",
  } as typeof message);
  expect(mocks.info).not.toHaveBeenCalled();
  expect(mocks.sound).not.toHaveBeenCalled();
});

it("ignores malformed and already read events", async () => {
  renderHook(useNotificationDelivery);
  await emit({ ...message, read: true });
  await emit({ ...message, createdAt: "invalid" });
  expect(mocks.info).not.toHaveBeenCalled();
});
