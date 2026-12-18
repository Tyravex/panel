import { useTranslation } from "react-i18next";
import type { SidebarItem } from "../config/navigation";
import { SidebarNavGroup } from "./SidebarNavGroup";
import { NavigationItem } from "@/shared/ui/navigation/NavigationItem";

type Props = { item: SidebarItem; onNavigate?: () => void; nested?: boolean };
export function SidebarNavItem({ item, onNavigate, nested = false }: Props) {
  const { t } = useTranslation();
  const label = t(
    item.labelKey ??
      `navigation.${item.label.toLowerCase().replace(/\W+/g, "")}`,
    { defaultValue: item.label },
  );
  if (item.children?.length)
    return (
      <SidebarNavGroup item={item} onNavigate={onNavigate}>
        {item.children.map((child) => (
          <SidebarNavItem
            key={child.path ?? child.label}
            item={child}
            nested
            onNavigate={onNavigate}
          />
        ))}
      </SidebarNavGroup>
    );
  return (
    <NavigationItem
      label={label}
      icon={item.icon}
      nested={nested}
      to={item.path}
      end={
        item.end ?? (item.path === "/admin" || item.path === "/admin/plugins")
      }
      onNavigate={onNavigate}
      excludeActivePaths={item.excludeActivePaths}
      disabledHint={t("sidebar.comingLater")}
      disabledBadge={t("sidebar.soon")}
    />
  );
}
