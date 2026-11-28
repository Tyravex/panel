import type { SidebarItem } from "../config/navigation";

export function isSidebarItemActive(
  item: SidebarItem,
  pathname: string,
): boolean {
  return !!(
    item.children?.some((child) => isSidebarItemActive(child, pathname)) ||
    (item.path &&
      !item.excludeActivePaths?.some(
        (path) => pathname === path || pathname.startsWith(path + "/"),
      ) &&
      (item.path === pathname ||
        (!item.end && pathname.startsWith(item.path + "/"))))
  );
}

export function sidebarGroupTarget(item: SidebarItem): string | undefined {
  return item.children?.some((child) => child.path === item.path)
    ? item.path
    : (item.children?.find((child) => child.path)?.path ?? item.path);
}
