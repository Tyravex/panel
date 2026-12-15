import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import type { SidebarItem } from "../config/navigation";
import { isSidebarItemActive } from "../lib/isSidebarItemActive";
import { SidebarGroupsContext, sidebarGroupId } from "../model/sidebarGroups.context";

/** Sibling submenus share one open branch; navigating selects the active branch again. */
export function SidebarGroups({ items, children }: {
  items: readonly SidebarItem[];
  children: ReactNode;
}) {
  const { pathname, key } = useLocation();
  const [choice, setChoice] = useState<{ locationKey: string; id: string | null } | null>(null);
  if (choice && choice.locationKey !== key) setChoice(null);
  const active = items.find((item) => item.children?.length && isSidebarItemActive(item, pathname));
  const openId = choice?.locationKey === key ? choice.id : active ? sidebarGroupId(active) : null;
  return (
    <SidebarGroupsContext.Provider value={{ openId, select: (id) => setChoice({ locationKey: key, id }) }}>
      {children}
    </SidebarGroupsContext.Provider>
  );
}
