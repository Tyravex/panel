import { expect, it } from "vitest";
import { createDefaultNotificationPreferences } from "@shared/types";
import { applyNotificationPreset } from "../notificationPresets";
it("preserves external channel consent while selecting important events", () => {
  const value = createDefaultNotificationPreferences();
  value.channels.email = false;
  value.channels.discord = true;
  const next = applyNotificationPreset(value, "important");
  expect(next.severities).toEqual({
    critical: true,
    error: true,
    warning: true,
    info: false,
    success: false,
  });
  expect(next.showSuccess).toBe(false);
  expect(next.channels.email).toBe(false);
  expect(next.channels.discord).toBe(true);
  expect(value.severities.info).toBe(true);
});
it("quiet mode keeps the inbox and provider choices, and all-events restores browser toasts", () => {
  const value = createDefaultNotificationPreferences();
  value.channels.sound = true;
  const quiet = applyNotificationPreset(value, "quiet");
  expect(quiet.channels).toEqual({
    ...value.channels,
    toast: false,
    sound: false,
  });
  expect(applyNotificationPreset(quiet, "all").channels).toEqual({
    ...quiet.channels,
    panel: true,
    toast: true,
  });
});
