import { useState } from "react";
import { useLocation } from "react-router-dom";
import type { SidebarSection } from "../config/navigation";
import { isSidebarItemActive } from "../lib/isSidebarItemActive";

export function useSidebarSections(sections: SidebarSection[]) {
  const { pathname } = useLocation();
  const [choices, setChoices] = useState<
    Record<string, { pathname: string; open: boolean }>
  >({});
  const expanded = Object.fromEntries(
    sections.map((section) => {
      const active = section.items.some((item) =>
        isSidebarItemActive(item, pathname),
      );
      const choice = choices[section.id];
      const open =
        choice?.pathname === pathname
          ? choice.open
          : active ||
            (choice?.open ??
              ["management", "account", "favorites"].includes(section.id));
      return [section.id, open];
    }),
  );
  const toggle = (id: string) =>
    setChoices((previous) => ({
      ...previous,
      [id]: { pathname, open: !expanded[id] },
    }));
  return { expanded, toggle };
}
