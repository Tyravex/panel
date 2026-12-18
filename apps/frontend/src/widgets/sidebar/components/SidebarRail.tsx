import type { Ref } from "react";
import { LayoutDashboard, PanelLeftOpen, Puzzle, Star } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePanelBranding } from "@/shared/branding/branding";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { UserNavigation } from "@/features/navigation/components/UserNavigation";
import { NavigationItem } from "@/shared/ui/navigation/NavigationItem";
import { navigationStyles } from "@/shared/ui/navigation/styles";
import { PluginSidebarSlots } from "@/features/plugins/sdk/slots";
import type { SidebarSection } from "../config/navigation";
import { isSidebarItemActive } from "../lib/isSidebarItemActive";
import { SidebarGroups } from "./SidebarGroups";
import { SidebarNavItem } from "./SidebarNavItem";
import { FavoriteServices } from "./FavoriteServices";
import { SidebarRailPopover } from "./SidebarRailPopover";
import { PanelSwitcher } from "./PanelSwitcher";

export function SidebarRail({
  sections,
  isAdmin,
  onExpand,
  expandButtonRef,
  onNavigate,
}: {
  sections: SidebarSection[];
  isAdmin: boolean;
  onExpand: () => void;
  expandButtonRef?: Ref<HTMLButtonElement>;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { panelName } = usePanelBranding();
  const account = sections.find((section) => section.id === "account");
  const navigationLabel = isAdmin
    ? t("sidebar.administrationNavigation")
    : t("sidebar.mainNavigation");
  const sectionPopover = (section: SidebarSection) => (
    <SidebarRailPopover
      key={section.id}
      label={t(`sidebar.sections.${section.id}`, {
        defaultValue: section.label,
      })}
      icon={section.icon}
      active={section.items.some((item) => isSidebarItemActive(item, pathname))}
      onNavigate={onNavigate}
    >
      <SidebarGroups items={section.items}>
        {section.items.map((item) => (
          <SidebarNavItem key={item.path ?? item.label} item={item} />
        ))}
      </SidebarGroups>
    </SidebarRailPopover>
  );
  return (
    <aside className="sticky top-0 hidden h-dvh w-[64px] shrink-0 flex-col items-center gap-2 border-r border-border-subtle bg-surface py-3 lg:flex">
      <NavLink
        to={isAdmin ? "/admin" : "/dashboard"}
        title={panelName}
        aria-label={panelName}
        onClick={onNavigate}
        className={navigationStyles.railItem}
      >
        <BrandMark decorative className="size-8" />
      </NavLink>
      <button
        ref={expandButtonRef}
        type="button"
        title={t("sidebar.expand")}
        aria-label={t("sidebar.expand")}
        onClick={onExpand}
        className={`${navigationStyles.railItem} ${navigationStyles.inactive}`}
      >
        <PanelLeftOpen size={18} aria-hidden="true" />
      </button>
      <nav
        aria-label={navigationLabel}
        className="sidebar-scroll flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overscroll-contain py-1"
      >
        {isAdmin ? (
          <NavigationItem
            to="/admin"
            end
            label={t("navigation.overview")}
            icon={LayoutDashboard}
            iconOnly
            onNavigate={onNavigate}
          />
        ) : (
          <UserNavigation iconOnly onNavigate={onNavigate} />
        )}
        <SidebarRailPopover
          label={t("sidebar.extensionLinks")}
          icon={Puzzle}
          onNavigate={onNavigate}
        >
          <div className="group/plugins">
            <PluginSidebarSlots staff={isAdmin} />
            <p className="px-2 py-2 text-xs text-text-secondary group-has-[a]/plugins:hidden">
              {t("sidebar.extensionLinksHelp")}
            </p>
          </div>
        </SidebarRailPopover>
        {sections
          .filter((section) => section.id !== "account")
          .map(sectionPopover)}
        {!isAdmin && (
          <SidebarRailPopover
            label={t("sidebar.favorites.title")}
            icon={Star}
            onNavigate={onNavigate}
          >
            <FavoriteServices />
          </SidebarRailPopover>
        )}
      </nav>
      <nav
        aria-label={t("profile.workspace.navigationLabel")}
        className="flex shrink-0 flex-col items-center gap-2 border-t border-border-subtle pt-2"
      >
        {account && sectionPopover(account)}
        <PanelSwitcher isAdmin={isAdmin} onNavigate={onNavigate} collapsed />
      </nav>
    </aside>
  );
}
