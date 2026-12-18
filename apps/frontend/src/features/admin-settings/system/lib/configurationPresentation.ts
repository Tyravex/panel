import type { ConfigurationChange, AlertSettings } from "@shared/types";
import { defaultAlertManagement, SYSTEM_ALERT_EVENTS } from "@shared/types";
import { alertRuleDefaults } from "../../notifications/management/lib/alertRuleDefaults";

export type ConfigurationDisplayChange = ConfigurationChange & {
  path: string[];
};
const sensitive = /password|secret|token|privatekey/i;
export function configurationTechnicalChanges(
  changes: readonly ConfigurationChange[],
) {
  const redact = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(redact)
      : object(value)
        ? Object.fromEntries(
            Object.entries(value).map(([key, entry]) => [
              key,
              sensitive.test(key) ? "[redacted]" : redact(entry),
            ]),
          )
        : value;
  return changes.map((change) => ({
    ...change,
    before: sensitive.test(change.field) ? "[redacted]" : redact(change.before),
    after: sensitive.test(change.field) ? "[redacted]" : redact(change.after),
  }));
}
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const equal = (before: unknown, after: unknown) =>
  JSON.stringify(before) === JSON.stringify(after);
const itemKey = (value: unknown) =>
  object(value) ? String(value.event ?? value.id ?? "") : "";

/** Compare keyed policies by identity so adding one rule does not shift every later row. */
function flatten(
  before: unknown,
  after: unknown,
  path: string[],
  rows: ConfigurationDisplayChange[],
) {
  if (equal(before, after)) return;
  if (
    (object(before) || object(after)) &&
    path[path.length - 1] !== "defaultRecipients"
  ) {
    const previous = object(before) ? before : {};
    const next = object(after) ? after : {};
    for (const key of new Set([...Object.keys(previous), ...Object.keys(next)]))
      flatten(previous[key], next[key], [...path, key], rows);
    return;
  }
  if (
    Array.isArray(before) &&
    Array.isArray(after) &&
    [...before, ...after].every((item) => !!itemKey(item))
  ) {
    const previous = new Map(before.map((item) => [itemKey(item), item]));
    const next = new Map(after.map((item) => [itemKey(item), item]));
    for (const key of new Set([...previous.keys(), ...next.keys()])) {
      const old = previous.get(key),
        current = next.get(key);
      const title =
        object(current) && typeof current.name === "string"
          ? current.name
          : object(old) && typeof old.name === "string"
            ? old.name
            : key;
      flatten(old, current, [...path, title], rows);
    }
    return;
  }
  rows.push({ field: path.join("."), path, before, after });
}

function effectiveManagement(value: unknown, settings?: AlertSettings) {
  const source = object(value) ? value : {};
  const defaults = defaultAlertManagement();
  const rules = Array.isArray(source.rules) ? source.rules : [];
  return {
    ...defaults,
    ...source,
    retention: {
      ...defaults.retention,
      ...(object(source.retention) ? source.retention : {}),
    },
    rules: settings
      ? [
          ...SYSTEM_ALERT_EVENTS.map(
            (event) =>
              rules.find((rule) => object(rule) && rule.event === event) ??
              alertRuleDefaults(event, settings),
          ),
          ...rules.filter(
            (rule) =>
              !object(rule) ||
              !SYSTEM_ALERT_EVENTS.some((event) => event === rule.event),
          ),
        ]
      : rules,
  };
}

export function configurationDisplayChanges(
  changes: readonly ConfigurationChange[],
  beforeSettings?: AlertSettings,
  afterSettings?: AlertSettings,
): ConfigurationDisplayChange[] {
  return changes.flatMap((change) => {
    const rows: ConfigurationDisplayChange[] = [];
    const before =
      change.field === "management"
        ? effectiveManagement(change.before, beforeSettings)
        : change.before;
    const after =
      change.field === "management"
        ? effectiveManagement(change.after, afterSettings)
        : change.after;
    flatten(before, after, [change.field], rows);
    // Explicit overrides may equal inherited defaults today; the storage change still needs disclosure.
    return rows.length ? rows : [{ ...change, path: [change.field] }];
  });
}
