import { createContext } from "react";
import type { SidebarItem } from "../config/navigation";

export const SidebarGroupsContext = createContext<{
  openId: string | null;
  select: (id: string | null) => void;
} | null>(null);

export const sidebarGroupId = (item: SidebarItem) =>
  item.path ?? item.labelKey ?? item.label;
