import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_SOUND_TONES,
  type NotificationPreferencePatch,
  type NotificationMetadata,
  type NotificationQuietHours,
  type ResolvedNotificationPreferences,
} from "./notification.types";

export function createDefaultNotificationPreferences(): ResolvedNotificationPreferences {
  return {
    showSuccess: true,
    categories: Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((category) => [category, true]),
    ) as ResolvedNotificationPreferences["categories"],
    channels: {
      panel: true,
      toast: true,
      email: false,
      discord: false,
      sound: false,
    },
    version: 0,
    capabilities: { emailReady: false, discordReady: false },
    severities: {
      info: true,
      success: true,
      warning: true,
      error: true,
      critical: true,
    },
    hideContent: false,
    hideServiceName: false,
    hideTechnicalDetails: false,
    categoryOverrides: {},
    sound: { tone: "soft", volume: 35 },
    quietHours: {
      enabled: false,
      start: "22:00",
      end: "07:00",
      days: [1, 2, 3, 4, 5, 6, 7],
      timeZone: "UTC",
    },
  };
}
/** Legacy fixtures and old accounts inherit safe defaults without sharing mutable objects. */
export function normalizeNotificationPreferences(
  raw: unknown,
  legacyShowSuccess = true,
): ResolvedNotificationPreferences {
  const result = createDefaultNotificationPreferences();
  result.showSuccess = legacyShowSuccess;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
  const value = raw as Record<string, unknown>;
  if (typeof value.showSuccess === "boolean")
    result.showSuccess = value.showSuccess;
  for (const [field, keys] of [
    ["categories", NOTIFICATION_CATEGORIES],
    ["channels", NOTIFICATION_CHANNELS],
    ["severities", NOTIFICATION_SEVERITIES],
  ] as const) {
    const map = value[field];
    if (map && typeof map === "object" && !Array.isArray(map))
      for (const key of keys) {
        const entry = (map as Record<string, unknown>)[key];
        if (typeof entry === "boolean")
          (result[field] as Record<string, boolean>)[key] = entry;
      }
  }
  if (typeof value.hideContent === "boolean")
    result.hideContent = value.hideContent;
  for (const field of ["hideServiceName", "hideTechnicalDetails"] as const)
    if (typeof value[field] === "boolean") result[field] = value[field];
  if (validNotificationCategoryOverrides(value.categoryOverrides))
    result.categoryOverrides = JSON.parse(
      JSON.stringify(value.categoryOverrides),
    );
  if (validNotificationSoundPatch(value.sound))
    Object.assign(result.sound, value.sound);
  if (validNotificationQuietHoursPatch(value.quietHours)) {
    Object.assign(result.quietHours, value.quietHours);
    result.quietHours.days = [...result.quietHours.days];
  }
  if (Number.isSafeInteger(value.version) && (value.version as number) >= 0)
    result.version = value.version as number;
  const capabilities = value.capabilities as
    Record<string, unknown> | undefined;
  if (capabilities && typeof capabilities === "object") {
    result.capabilities.emailReady = capabilities.emailReady === true;
    result.capabilities.discordReady = capabilities.discordReady === true;
  }
  return result;
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
export function validNotificationCategoryOverrides(value: unknown): boolean {
  return (
    object(value) &&
    Object.entries(value).every(
      ([category, override]) =>
        (NOTIFICATION_CATEGORIES as readonly string[]).includes(category) &&
        object(override) &&
        Object.keys(override).every((field) =>
          ["channels", "severities"].includes(field),
        ) &&
        (["channels", "severities"] as const).every(
          (field) =>
            override[field] === undefined ||
            (object(override[field]) &&
              Object.entries(override[field]).every(
                ([key, enabled]) =>
                  (field === "channels"
                    ? NOTIFICATION_CHANNELS
                    : (NOTIFICATION_SEVERITIES as readonly string[])
                  ).includes(key as never) && typeof enabled === "boolean",
              )),
        ),
    )
  );
}
/** Category choices override account delivery defaults, never provider readiness or RBAC. */
export function notificationChannelEnabled(
  preferences: ResolvedNotificationPreferences,
  metadata: Pick<NotificationMetadata, "category">,
  channel: (typeof NOTIFICATION_CHANNELS)[number],
): boolean {
  return (
    preferences.categoryOverrides?.[metadata.category]?.channels?.[channel] ??
    preferences.channels[channel]
  );
}
export function validNotificationSoundPatch(value: unknown): boolean {
  return (
    object(value) &&
    Object.keys(value).every((key) => ["tone", "volume"].includes(key)) &&
    (value.tone === undefined ||
      (NOTIFICATION_SOUND_TONES as readonly unknown[]).includes(value.tone)) &&
    (value.volume === undefined ||
      (Number.isInteger(value.volume) &&
        (value.volume as number) >= 0 &&
        (value.volume as number) <= 100))
  );
}
export function validNotificationQuietHoursPatch(value: unknown): boolean {
  if (
    !object(value) ||
    Object.keys(value).some(
      (key) => !["enabled", "start", "end", "days", "timeZone"].includes(key),
    )
  )
    return false;
  if (value.enabled !== undefined && typeof value.enabled !== "boolean")
    return false;
  for (const key of ["start", "end"])
    if (
      value[key] !== undefined &&
      (typeof value[key] !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(value[key]))
    )
      return false;
  if (
    value.days !== undefined &&
    (!Array.isArray(value.days) ||
      !value.days.length ||
      value.days.length > 7 ||
      new Set(value.days).size !== value.days.length ||
      value.days.some((day) => !Number.isInteger(day) || day < 1 || day > 7))
  )
    return false;
  if (value.timeZone !== undefined) {
    if (
      typeof value.timeZone !== "string" ||
      value.timeZone.length > 100 ||
      !value.timeZone.length
    )
      return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: value.timeZone }).format(0);
    } catch {
      return false;
    }
  }
  return true;
}
/** Partial service overrides retain all unrelated account choices and provider capabilities. */
export function mergeNotificationPreferences(
  base: ResolvedNotificationPreferences,
  patch: NotificationPreferencePatch,
): ResolvedNotificationPreferences {
  return normalizeNotificationPreferences({
    ...base,
    ...patch,
    categories: { ...base.categories, ...patch.categories },
    channels: { ...base.channels, ...patch.channels },
    severities: { ...base.severities, ...patch.severities },
    sound: { ...base.sound, ...patch.sound },
    quietHours: { ...base.quietHours, ...patch.quietHours },
    categoryOverrides: {
      ...base.categoryOverrides,
      ...patch.categoryOverrides,
    },
  });
}
export function notificationEventEnabled(
  preferences: ResolvedNotificationPreferences,
  metadata: Pick<NotificationMetadata, "category" | "severity">,
): boolean {
  return (
    preferences.categories[metadata.category] &&
    (preferences.categoryOverrides?.[metadata.category]?.severities?.[
      metadata.severity
    ] ??
      preferences.severities[metadata.severity]) &&
    (metadata.severity !== "success" || preferences.showSuccess)
  );
}
/** Quiet hours affect browser interruptions only. A selected day owns the interval's start. */
export function isNotificationQuietTime(
  quiet: NotificationQuietHours,
  now = new Date(),
): boolean {
  if (
    !quiet.enabled ||
    !validNotificationQuietHoursPatch(quiet) ||
    !Number.isFinite(now.getTime())
  )
    return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: quiet.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((value) => value.type === type)?.value ?? "";
  const day =
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(part("weekday")) +
    1;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const toMinute = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const start = toMinute(quiet.start),
    end = toMinute(quiet.end);
  if (start < end)
    return quiet.days.includes(day) && minute >= start && minute < end;
  // Equal times represent a full day beginning at the configured start, not an empty interval.
  return minute >= start
    ? quiet.days.includes(day)
    : minute < end && quiet.days.includes(day === 1 ? 7 : day - 1);
}
