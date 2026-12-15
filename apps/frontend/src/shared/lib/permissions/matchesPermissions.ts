export type PermissionMatch = "all" | "any";
export function matchesPermissions(
  permissions: readonly string[],
  required: string | readonly string[],
  match: PermissionMatch = "all",
): boolean {
  const names = typeof required === "string" ? [required] : required;
  return match === "any"
    ? names.some((name) => permissions.includes(name))
    : names.every((name) => permissions.includes(name));
}
