import {
  NOTIFICATION_CATEGORIES,
  createDefaultNotificationPreferences,
  type ResolvedNotificationPreferences,
} from "@shared/types";
export type NotificationPreset = "all" | "important" | "quiet";
export function notificationPresetName(
  value: ResolvedNotificationPreferences,
): NotificationPreset | "custom" {
  if (
    !value.channels.toast &&
    !value.channels.sound &&
    Object.values(value.categoryOverrides).every(
      (override) => !override?.channels?.toast && !override?.channels?.sound,
    )
  )
    return "quiet";
  for (const name of ["all", "important"] as const) {
    const preset = applyNotificationPreset(
      createDefaultNotificationPreferences(),
      name,
    );
    if (
      value.showSuccess === preset.showSuccess &&
      Object.keys(value.categoryOverrides).every(
        (key) =>
          !Object.values(
            value.categoryOverrides[
              key as keyof typeof value.categoryOverrides
            ] ?? {},
          ).some((map) => Object.keys(map ?? {}).length),
      ) &&
      JSON.stringify(value.categories) === JSON.stringify(preset.categories) &&
      JSON.stringify(value.severities) === JSON.stringify(preset.severities) &&
      value.channels.panel &&
      value.channels.toast
    )
      return name;
  }
  return "custom";
}
/** Presets are drafts. No preset enables a provider or requests browser permissions. */
export function applyNotificationPreset(
  value: ResolvedNotificationPreferences,
  preset: NotificationPreset,
): ResolvedNotificationPreferences {
  if (preset === "quiet")
    return {
      ...value,
      channels: { ...value.channels, toast: false, sound: false },
      categoryOverrides: Object.fromEntries(
        Object.entries(value.categoryOverrides).map(([category, override]) => [
          category,
          {
            ...override,
            channels: { ...override?.channels, toast: false, sound: false },
          },
        ]),
      ),
    };
  return {
    ...value,
    categoryOverrides: {},
    showSuccess: preset === "all",
    categories: Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((category) => [category, true]),
    ) as ResolvedNotificationPreferences["categories"],
    severities: {
      critical: true,
      error: true,
      warning: true,
      info: preset === "all",
      success: preset === "all",
    },
    channels: { ...value.channels, panel: true, toast: true },
  };
}
