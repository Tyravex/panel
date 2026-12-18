import type { ConfigurationChange } from "@shared/types";

/** Configuration documents contain JSON values; key order must not create artificial changes. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}

export function configurationChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields?: readonly string[],
): ConfigurationChange[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(
      (field) =>
        field !== "mfaRequiredSince" && (!fields || fields.includes(field)),
    )
    .filter((field) => canonical(before[field]) !== canonical(after[field]))
    .map((field) => ({ field, before: before[field], after: after[field] }));
}
