import { Menu } from "lucide-react";
import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { usePanelBranding } from "@/shared/branding/branding";
import { useTranslation } from "react-i18next";
import type { RefObject } from "react";
import { useLocation } from "react-router-dom";

import { NotificationsDropdown } from "./NotificationsDropdown";
import { ProfileDropdown } from "./ProfileDropdown";
import { PrivacyModeToggle } from "./PrivacyModeToggle";
import { accountNavigation } from "@/features/navigation/config/accountNavigation";

interface NavbarProps {
  onOpenMobileMenu: () => void;
  isMobileMenuOpen: boolean;
  mobileMenuTriggerRef: RefObject<HTMLButtonElement | null>;
}

export const Navbar = ({
  onOpenMobileMenu,
  isMobileMenuOpen,
  mobileMenuTriggerRef,
}: NavbarProps) => {
  const { t } = useTranslation();
  const { panelName, shortName } = usePanelBranding();
  const { pathname } = useLocation();
  const accountTitle = accountNavigation.find(
    (item) => item.path === pathname,
  )?.labelKey;
  const title =
    accountTitle ??
    (pathname.startsWith("/profile")
      ? "profile.title"
      : pathname.startsWith("/settings")
        ? "navigation.settings"
        : pathname.startsWith("/admin")
          ? "navigation.adminPanel"
          : pathname.startsWith("/services/")
            ? "navigation.services"
            : "navigation.overview");

  return (
    <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-xl">
      <div className="flex min-h-[var(--panel-navbar-height)] items-center justify-between gap-3 px-[var(--panel-page-gutter)]">
        <div className="flex min-w-0 items-center gap-3">
          {/* Mobile navigation trigger */}
          <button
            ref={mobileMenuTriggerRef}
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t("Navbar.Navigation.openMenu")}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-sidebar"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-text-primary transition-colors hover:bg-white/10 lg:hidden"
          >
            <Menu size={22} aria-hidden="true" />
          </button>

          {/* Mobile branding */}
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <BrandMark decorative className="size-8" />
            <span className="truncate text-base font-bold tracking-tight text-text-primary">
              {shortName || panelName}
            </span>
          </div>

          {/* Desktop page heading */}
          <div className="hidden lg:block">
            <p className="text-sm font-semibold text-text-primary">
              {t(title)}
            </p>
            <p
              className="max-w-80 truncate text-xs text-text-secondary"
              title={panelName}
            >
              {panelName}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <PrivacyModeToggle />
          <NotificationsDropdown />
          <ProfileDropdown />
        </div>
      </div>
    </header>
  );
};
