import type { AuditEntry } from "@shared/types";

export function actorName(entry: AuditEntry): string | null {
  return entry.actorSnapshot?.username || entry.actor?.username || null;
}
export function targetName(entry: AuditEntry): string | null {
  if (entry.targetSnapshot?.name) return entry.targetSnapshot.name;
  const metadata = entry.metadata as Record<string, unknown> | null;
  const name =
    metadata?.name ?? (entry.targetType === "USER" ? metadata?.username : null);
  return typeof name === "string" ? name : null;
}
export function targetLink(entry: AuditEntry, permissions: readonly string[]) {
  const routes: Record<string, [string, string]> = {
    USER: ["user:read", "/admin/users/"],
    SERVICE: ["service:read:any", "/admin/services/"],
    NODE: ["node:read", "/admin/nodes/"],
    EGG: ["egg:read", "/admin/eggs/"],
    EGG_REPOSITORY: ["egg:read", "/admin/eggs/repositories/"],
  };
  const route = routes[entry.targetType];
  return route && permissions.includes(route[0])
    ? route[1] + encodeURIComponent(entry.targetId)
    : null;
}
export function auditChanges(
  metadata: unknown,
): { field: string; before: unknown; after: unknown }[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    return [];
  const value = metadata as Record<string, unknown>;
  const before = value.previous ?? value.before;
  const after = value.next ?? value.after;
  if (
    !before ||
    !after ||
    typeof before !== "object" ||
    typeof after !== "object" ||
    Array.isArray(before) ||
    Array.isArray(after)
  )
    return [];
  const previous = before as Record<string, unknown>,
    next = after as Record<string, unknown>;
  return [...new Set([...Object.keys(previous), ...Object.keys(next)])]
    .filter(
      (field) =>
        JSON.stringify(previous[field]) !== JSON.stringify(next[field]),
    )
    .map((field) => ({ field, before: previous[field], after: next[field] }));
}
export function localDate(value: string) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function dateBoundary(value: string, end = false) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  if (end) date.setDate(date.getDate() + 1);
  return date.toISOString();
}
export function valueText(value: unknown): string {
  return value === undefined || value === null
    ? "\u2014"
    : typeof value === "string"
      ? value
      : JSON.stringify(value, null, 2);
}
