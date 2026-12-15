import { matchesPermissions } from "@/shared/lib/permissions/matchesPermissions";
import type { SidebarItem } from "../config/navigation";

type SidebarUser =
  | { permissions: readonly string[]; roles?: readonly string[] }
  | null
  | undefined;

/** Filter descendants too, so a visible group never exposes unavailable routes. */
export function filterSidebarItems(
  items: readonly SidebarItem[],
  user: SidebarUser,
): SidebarItem[] {
  return items.flatMap((item) => {
    if (
      (item.ownerOnly && !user?.roles?.includes("Owner")) ||
      (item.permission &&
        !matchesPermissions(
          user?.permissions ?? [],
          item.permission,
          item.permissionMatch,
        ))
    )
      return [];
    if (!item.children) return [item];
    const children = filterSidebarItems(item.children, user);
    return children.length ? [{ ...item, children }] : [];
  });
}
