import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { SidebarItem } from "../config/navigation";
import { SidebarNavGroup } from "./SidebarNavGroup";
import { navigationStyles } from '@/shared/ui/navigation/styles';

type Props = { item: SidebarItem; onNavigate?: () => void; nested?: boolean };
export function SidebarNavItem({ item, onNavigate, nested = false }: Props) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const excluded = item.excludeActivePaths?.some(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );
  const Icon = item.icon;
  const label = t(
    item.labelKey ??
      `navigation.${item.label.toLowerCase().replace(/\W+/g, "")}`,
    { defaultValue: item.label },
  );
  const base = `${nested ? navigationStyles.nestedItem : navigationStyles.item} font-medium`;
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
  if (!item.path)
    return (
      <div
        aria-disabled="true"
        title={t("sidebar.comingLater")}
        className={`${base} cursor-not-allowed text-text-secondary opacity-50`}
      >
        <Icon size={18} className={navigationStyles.icon} aria-hidden="true" />
        <span>{label}</span>
        <span className="ml-auto text-[10px]">{t("sidebar.soon")}</span>
      </div>
    );
  return (
    <NavLink
      to={item.path}
      end={
        item.end ?? (item.path === "/admin" || item.path === "/admin/plugins")
      }
      onClick={onNavigate}
      className={({ isActive }) =>
        `${base} ${isActive && !excluded ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5 hover:text-text-primary"}`
      }
      aria-current={excluded ? false : undefined}
    >
      <Icon size={18} className={navigationStyles.icon} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  );
}
