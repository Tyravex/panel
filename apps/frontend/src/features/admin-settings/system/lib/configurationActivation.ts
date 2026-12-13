import type { ConfigurationRecord } from "@shared/types";
import { validateConfiguration } from "@shared/types";
import type { SecurityView } from "../config/configurationViews";

export function configurationActivation(
  record: ConfigurationRecord,
  view?: SecurityView,
  now = Date.now(),
) {
  const current = record.value as unknown as Record<string, unknown>;
  if (record.section === "operations" || record.section === "resources")
    return null;
  if (record.section === "security" && view !== "mfa") return null;
  const field =
    record.section === "maintenance"
      ? "mode"
      : record.section === "security"
        ? "mfaEnabled"
        : record.section === "updates"
          ? "automaticChecks"
          : "enabled";
  const enabled =
    field === "mode" ? current.mode !== "off" : current[field] === true;
  // Starting maintenance requires an explicit mode and time window in the editor.
  if (
    field === "mode" &&
    (!enabled || (current.endsAt && Date.parse(String(current.endsAt)) <= now))
  )
    return { enabled: false, value: null, field, blocked: false };
  const value = { ...current, [field]: field === "mode" ? "off" : !enabled };
  let blocked = false;
  try {
    validateConfiguration(record.section, value);
  } catch {
    blocked = true;
  }
  return { enabled, value, field, blocked };
}

export function scopeConfigurationDraft(
  current: Record<string, unknown>,
  candidate: Record<string, unknown>,
  fields?: readonly string[],
) {
  const next = {
    ...current,
    ...Object.fromEntries(
      Object.entries(candidate).filter(
        ([field]) =>
          field !== "mfaRequiredSince" && (!fields || fields.includes(field)),
      ),
    ),
  };
  return next;
}
