import {
  DEFAULT_CONFIGURATION,
  ALERT_RECIPIENT_PERMISSIONS,
  type ConfigurationSection,
  type ConfigurationValues,
  type MaintenanceSettings,
} from "./system-settings.types";
import { validatePanelUpdateSettings } from "../panel-updates/settings";
import { validateAlertManagement } from "../notifications/alert-management.validation";

export const CONFIGURATION_SECTIONS = Object.keys(
  DEFAULT_CONFIGURATION,
) as ConfigurationSection[];
export function isConfigurationSection(
  value: string,
): value is ConfigurationSection {
  return CONFIGURATION_SECTIONS.includes(value as ConfigurationSection);
}
export function validateConfiguration<K extends ConfigurationSection>(
  section: K,
  raw: unknown,
): ConfigurationValues[K] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("INVALID_CONFIGURATION");
  const value = (
    section === "alerts"
      ? {
          recipientPermissions: ["system:read"],
          repeatIntervalMinutes: 60,
          notifyRecovery: true,
          management: null,
          ...raw,
        }
      : raw
  ) as Record<string, unknown>;
  const defaults = DEFAULT_CONFIGURATION[section];
  if (
    Object.keys(value).length !== Object.keys(defaults).length ||
    Object.keys(value).some(
      (key) => !Object.prototype.hasOwnProperty.call(defaults, key),
    )
  )
    throw new Error("INVALID_CONFIGURATION");
  const integer = (key: string, min: number, max: number, nullable = false) => {
    if (
      !(nullable && value[key] === null) &&
      (typeof value[key] !== "number" ||
        !Number.isSafeInteger(value[key]) ||
        Number(value[key]) < min ||
        Number(value[key]) > max)
    )
      throw new Error("INVALID_CONFIGURATION");
  };
  const text = (key: string, max: number) => {
    if (
      typeof value[key] !== "string" ||
      value[key].length > max ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value[key] as string)
    )
      throw new Error("INVALID_CONFIGURATION");
  };
  for (const [key, initial] of Object.entries(defaults))
    if (typeof initial === "boolean" && typeof value[key] !== "boolean")
      throw new Error("INVALID_CONFIGURATION");
  if (section === "updates") validatePanelUpdateSettings(value);
  if (section === "maintenance") {
    if (
      !["off", "banner", "read-only", "restricted"].includes(String(value.mode))
    )
      throw new Error("INVALID_CONFIGURATION");
    text("messagePl", 1000);
    text("messageEn", 1000);
    for (const key of ["startsAt", "endsAt"])
      if (
        value[key] !== null &&
        (typeof value[key] !== "string" ||
          !/^\d{4}-\d{2}-\d{2}T/.test(value[key] as string) ||
          Number.isNaN(Date.parse(value[key] as string)))
      )
        throw new Error("INVALID_CONFIGURATION");
    if (
      value.startsAt &&
      value.endsAt &&
      Date.parse(String(value.startsAt)) >= Date.parse(String(value.endsAt))
    )
      throw new Error("INVALID_CONFIGURATION_WINDOW");
    if (
      ["read-only", "restricted"].includes(String(value.mode)) &&
      !value.endsAt
    )
      throw new Error("MAINTENANCE_END_REQUIRED");
  }
  if (section === "security") {
    integer("loginIpLimit", 5, 500);
    integer("loginAccountLimit", 3, 100);
    integer("loginWindowMinutes", 1, 60);
    integer("maxIdleMinutes", 5, 1440, true);
    integer("maxConcurrentSessions", 1, 100, true);
    integer("absoluteLifetimeHours", 1, 720);
    integer("mfaGraceHours", 1, 168);
    if (value.requireAdminMfa && !value.mfaEnabled)
      throw new Error("MFA_ENABLE_REQUIRED");
    if (
      value.mfaRequiredSince !== null &&
      (typeof value.mfaRequiredSince !== "string" ||
        Number.isNaN(Date.parse(value.mfaRequiredSince)))
    )
      throw new Error("INVALID_CONFIGURATION");
  }
  if (section === "mail") {
    text("host", 253);
    text("username", 254);
    text("from", 254);
    integer("port", 1, 65535);
    if (
      value.enabled &&
      (!/^[a-zA-Z0-9.-]+$/.test(String(value.host)) ||
        !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(String(value.from)))
    )
      throw new Error("INVALID_CONFIGURATION_MAIL");
  }
  if (section === "backups") {
    integer("hourUtc", 0, 23);
    integer("retentionCount", 1, 1000);
    integer("manualRetentionCount", 1, 1000);
    integer("storageLimitMb", 1024, 10485760, true);
  }
  if (section === "alerts") {
    if (value.management !== null) validateAlertManagement(value.management);
    integer("offlineMinutes", 1, 1440);
    integer("minFreeDiskPercent", 1, 50);
    integer("certificateWarningDays", 1, 90);
    integer("backupStorageWarningPercent", 50, 99);
    integer("repeatIntervalMinutes", 5, 1440);
    if (
      !Array.isArray(value.recipientPermissions) ||
      value.recipientPermissions.length < 1 ||
      value.recipientPermissions.length > ALERT_RECIPIENT_PERMISSIONS.length ||
      new Set(value.recipientPermissions).size !==
        value.recipientPermissions.length ||
      value.recipientPermissions.some(
        (permission) =>
          !ALERT_RECIPIENT_PERMISSIONS.includes(
            permission as (typeof ALERT_RECIPIENT_PERMISSIONS)[number],
          ),
      )
    ) {
      throw new Error("INVALID_CONFIGURATION");
    }
  }
  if (section === "operations") integer("historyRetentionDays", 0, 3650);
  if (
    section === "operations" &&
    Number(value.historyRetentionDays) > 0 &&
    Number(value.historyRetentionDays) < 7
  )
    throw new Error("INVALID_CONFIGURATION");
  if (section === "resources") {
    if (!Array.isArray(value.presets) || value.presets.length > 50)
      throw new Error("INVALID_CONFIGURATION");
    const ids = new Set<string>();
    for (const rawPreset of value.presets) {
      if (
        !rawPreset ||
        typeof rawPreset !== "object" ||
        Array.isArray(rawPreset)
      )
        throw new Error("INVALID_CONFIGURATION");
      const preset = rawPreset as Record<string, unknown>;
      if (
        Object.keys(preset).sort().join(",") !==
          "cpuPercent,diskMb,id,memoryMb,name" ||
        typeof preset.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,50}$/.test(preset.id) ||
        ids.has(preset.id) ||
        typeof preset.name !== "string" ||
        !preset.name.trim() ||
        preset.name.length > 80 ||
        /[\u0000-\u001f]/.test(preset.name)
      )
        throw new Error("INVALID_CONFIGURATION");
      ids.add(preset.id);
      for (const [field, maximum] of [
        ["memoryMb", 1048576],
        ["cpuPercent", 100],
        ["diskMb", 10485760],
      ] as const)
        if (
          !Number.isSafeInteger(preset[field]) ||
          Number(preset[field]) < 1 ||
          Number(preset[field]) > maximum
        )
          throw new Error("INVALID_CONFIGURATION");
    }
  }
  return JSON.parse(JSON.stringify(value)) as ConfigurationValues[K];
}

// Only persisted records are upgraded with additive defaults; API writes remain strict.
export function upgradeConfiguration<K extends ConfigurationSection>(
  section: K,
  raw: unknown,
): ConfigurationValues[K] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error("INVALID_CONFIGURATION");
  return validateConfiguration(section, {
    ...structuredClone(DEFAULT_CONFIGURATION[section]),
    ...raw,
  });
}
export function activeMaintenance(
  settings: MaintenanceSettings,
  now = Date.now(),
): boolean {
  return (
    settings.mode !== "off" &&
    (!settings.startsAt || Date.parse(settings.startsAt) <= now) &&
    (!settings.endsAt || now < Date.parse(settings.endsAt))
  );
}
export function effectiveIdleMinutes(
  user: number | null | undefined,
  maximum: number | null | undefined,
): number | null {
  const limits = [user, maximum].filter(
    (value): value is number => typeof value === "number" && value > 0,
  );
  return limits.length ? Math.min(...limits) : null;
}
