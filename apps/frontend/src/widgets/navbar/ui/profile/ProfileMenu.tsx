import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, LogOut } from "lucide-react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useLogout } from "@/features/auth/model/useLogout";
import { accountNavigation } from "@/features/navigation/config/accountNavigation";
import { Avatar } from "@/shared/ui/avatar/Avatar";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { ProfileMenuHeader } from "./ProfileMenuHeader";
import { useProfileMenu } from "../../model/useProfileMenu";
import { navigationStyles } from "@/shared/ui/navigation/styles";

export const ProfileMenu = () => {
  const { isOpen, setIsOpen, containerRef, triggerRef } = useProfileMenu();
  const user = useAuthStore((state) => state.user);
  const { logout } = useLogout();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const administrative = useLocation().pathname.startsWith("/admin");
  const go = (path: string) => {
    setIsOpen(false);
    navigate(
      administrative && path === "/settings/notifications"
        ? "/admin/account/notifications"
        : path,
    );
  };
  const role = user?.roles?.[0];
  const roleKey = role
    ? (
        {
          Owner: "owner",
          Admin: "administrator",
          Administrator: "administrator",
          User: "user",
        } as Record<string, string>
      )[role]
    : undefined;
  const roleLabel = roleKey
    ? t(`Navbar.ProfileDropdown.roles.${roleKey}`)
    : (role ?? t("Navbar.ProfileDropdown.roles.user"));
  const buttonClass = `${navigationStyles.item} w-full text-left text-text-secondary hover:bg-primary/10 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`;
  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setIsOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setIsOpen(true);
          }
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls="profile-dropdown"
        aria-label={t("Navbar.ProfileDropdown.menu")}
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-primary/10 lg:min-h-10 lg:py-1"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-xs font-bold text-background lg:size-8">
          <Avatar
            src={user?.avatar}
            name={user?.username ?? "U"}
            variant="solid"
            className="size-full rounded-full"
          />
        </span>
        <span className="hidden min-w-0 max-w-36 flex-col items-start sm:flex">
          <span className="w-full truncate text-sm font-semibold text-text-primary lg:text-[13px]">
            {user?.username ?? t("Navbar.ProfileDropdown.roles.user")}
          </span>
          <span className="w-full truncate text-xs text-text-secondary">
            {roleLabel}
          </span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`text-text-secondary transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      {isOpen && (
        <div
          id="profile-dropdown"
          role="dialog"
          aria-label={t("Navbar.ProfileDropdown.menu")}
          className="absolute right-0 z-50 mt-2 max-h-[calc(100dvh-5rem)] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-border-subtle bg-surface-elevated p-1.5 shadow-2xl"
        >
          <ProfileMenuHeader
            username={user?.username}
            email={user?.email}
            roleLabel={roleLabel}
          />
          <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary lg:py-1.5">
            {t("Navbar.ProfileDropdown.account")}
          </p>
          <div className="space-y-1">
            {accountNavigation.map(({ path, labelKey, icon: Icon }) => (
              <button
                key={path}
                data-profile-link
                type="button"
                className={buttonClass}
                onClick={() => go(path)}
              >
                <Icon
                  size={18}
                  className={navigationStyles.icon}
                  aria-hidden="true"
                />
                {t(labelKey)}
              </button>
            ))}
          </div>
          <div className="mt-1.5 border-t border-border-subtle px-1.5 py-2.5">
            <LanguageSwitcher />
          </div>
          <div className="border-t border-border-subtle pt-1.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                void logout();
              }}
              className={`${navigationStyles.item} w-full text-left text-status-danger hover:bg-status-danger/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}
            >
              <LogOut
                size={18}
                className={navigationStyles.icon}
                aria-hidden="true"
              />
              {t("Navbar.ProfileDropdown.logout")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
