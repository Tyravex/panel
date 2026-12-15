import { useState } from "react";
import { useLocation } from "react-router-dom";
import type { SidebarSection } from "../config/navigation";
import { isSidebarItemActive } from "../lib/isSidebarItemActive";

export function useSidebarSections(sections: SidebarSection[]) {
  const { pathname, key } = useLocation();
  const [choice, setChoice] = useState<{ locationKey: string; id: string | null } | null>(null);
  // Forget manual expansion on navigation, including browser Back/Forward.
  if (choice && choice.locationKey !== key) setChoice(null);
  const activeSection = sections.find((section) =>
    section.items.some((item) => isSidebarItemActive(item, pathname)),
  )?.id;
  const openId = choice?.locationKey === key
    ? choice.id
    : activeSection ?? (sections.some((section) => section.id === "management") ? "management" : null);
  const expanded = Object.fromEntries(
    sections.map((section) => [section.id, section.id === openId]),
  );
  const toggle = (id: string) =>
    setChoice({ locationKey: key, id: openId === id ? null : id });
  return { expanded, toggle };
}
