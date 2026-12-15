import { useMemo } from "react";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { usePanelBranding } from "@/shared/branding/branding";
import { PluginSidebarSlots } from "@/features/plugins/sdk/slots";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { UserNavigation } from "@/features/navigation";
import { adminSections, accountSection } from "./config/navigation";
import type { SidebarSection as Section } from "./config/navigation";
import { SidebarNavItem } from "./components/SidebarNavItem";
import { SidebarSection } from "./components/SidebarSection";
import { PanelSwitcher } from "./components/PanelSwitcher";
import { FavoriteServices } from "./components/FavoriteServices";
import { useSidebarSections } from "./hooks/useSidebarSections";
import { filterSidebarItems } from "./lib/filterSidebarItems";

interface SidebarProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ mobile = false, onNavigate }: SidebarProps) {
  const { t } = useTranslation();
  const { panelName, shortName, logoUrl } = usePanelBranding();
  const { pathname } = useLocation();
  const user = useAuthStore((state) => state.user);
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const sections = useMemo(
    () => (isAdmin ? [...adminSections, accountSection] : [accountSection]),
    [isAdmin],
  );
  const { expanded, toggle } = useSidebarSections(sections);

  const filtered: Section[] = sections
    .map((section) => ({
      ...section,
      items: filterSidebarItems(section.items, user),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <aside
      className={[
        "shrink-0 flex-col overflow-hidden border-r border-border-subtle bg-surface px-3 py-4 lg:py-3",
        mobile
          ? "flex h-full w-full"
          : "sticky top-0 hidden h-dvh w-[232px] lg:flex",
      ].join(" ")}
    >
      <NavLink
        to={isAdmin ? "/admin" : "/dashboard"}
        onClick={onNavigate}
        className="flex shrink-0 items-center gap-3 px-3 pb-4 lg:gap-2.5 lg:pb-3"
        title={panelName}
      >
        {logoUrl ? (
          <BrandMark className="h-10 max-w-full lg:h-8" variant="detailed" />
        ) : (
          <>
            <BrandMark decorative className="size-10 lg:size-8" />
            <span
              className="truncate text-xl font-bold tracking-tight lg:text-lg"
              title={panelName}
            >
              {shortName || panelName}
            </span>
          </>
        )}
      </NavLink>

      <nav
        aria-label={
          isAdmin
            ? t("sidebar.administrationNavigation")
            : t("sidebar.mainNavigation")
        }
        className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pb-4 lg:space-y-1.5 lg:pb-3"
      >
        <p className="px-3 text-xs font-semibold uppercase tracking-wider text-text-secondary lg:text-[11px]">
          {isAdmin ? t("sidebar.administration") : t("sidebar.userPanel")}
        </p>

        {isAdmin ? (
          <SidebarNavItem
            item={{
              path: "/admin",
              label: "Overview",
              icon: adminSections[0].icon,
            }}
            onNavigate={onNavigate}
          />
        ) : (
          <UserNavigation onNavigate={onNavigate} />
        )}

        <PluginSidebarSlots staff={isAdmin} onNavigate={onNavigate} />
        {filtered
          .filter((section) => section.id !== "account")
          .map((section) => (
            <SidebarSection
              key={section.id}
              section={section}
              open={expanded[section.id] ?? false}
              onToggle={() => toggle(section.id)}
              onNavigate={onNavigate}
            />
          ))}

        {!isAdmin && <FavoriteServices onNavigate={onNavigate} />}
      </nav>

      <nav
        aria-label={t("profile.workspace.navigationLabel")}
        className="max-h-[45dvh] shrink-0 overflow-y-auto overscroll-contain pb-2"
      >
        <SidebarSection
          section={accountSection}
          open={expanded.account ?? false}
          onToggle={() => toggle("account")}
          onNavigate={onNavigate}
        />
      </nav>
      <footer className="shrink-0 space-y-3 border-t border-border-subtle pt-3">
        {/* The switch stays pinned to the bottom and navigates to real routes. */}
        <PanelSwitcher isAdmin={isAdmin} onNavigate={onNavigate} />
        <p
          className="truncate px-3 text-xs text-text-secondary"
          title={panelName}
        >
          {panelName}
        </p>
      </footer>
    </aside>
  );
}
