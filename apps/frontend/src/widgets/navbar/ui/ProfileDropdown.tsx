import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { useAuthStore } from "@/app/store/auth.store";
import { useLogout } from "@/features/auth/model/useLogout";
import { profileTabs } from "@/features/profile/config/profileTabs";
import { Avatar } from "@/shared/ui/Avatar";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export const ProfileDropdown = () => {
  const location = useLocation();
  return (
    <ProfileMenu
      key={`${location.pathname}${location.search}${location.hash}`}
    />
  );
};

const ProfileMenu = () => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const user = useAuthStore((state) => state.user);
  const { logout } = useLogout();
  const { t } = useTranslation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!isOpen) return;
    const click = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node))
        setIsOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    containerRef.current
      ?.querySelector<HTMLButtonElement>("[data-profile-link]")
      ?.focus();
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [isOpen]);
  const go = (path: string) => {
    setIsOpen(false);
    navigate(path);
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
  const buttonClass =
    "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-text-secondary transition-colors hover:bg-primary/10 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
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
        className="flex min-h-10 items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-primary/10"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-xs font-bold text-background">
          <Avatar
            src={user?.avatar}
            name={user?.username ?? "U"}
            variant="solid"
            className="size-full rounded-full"
          />
        </span>
        <span className="hidden min-w-0 max-w-36 flex-col items-start sm:flex">
          <span className="w-full truncate text-sm font-semibold text-text-primary">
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
          className="absolute right-0 z-50 mt-3 max-h-[calc(100dvh-6rem)] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border-subtle bg-surface-elevated p-2 shadow-2xl"
        >
          <div className="mb-2 rounded-xl border border-border-subtle bg-surface p-4">
            <p className="truncate font-semibold">{user?.username}</p>
            <p className="mt-1 truncate text-xs text-text-secondary">
              <PrivateValue kind="email" value={user?.email} />
            </p>
            <span className="mt-3 inline-block rounded-lg bg-primary/10 px-2 py-1 text-xs text-primary">
              {roleLabel}
            </span>
          </div>
          <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            {t("Navbar.ProfileDropdown.account")}
          </p>
          <div className="space-y-1">
            {profileTabs.map(({ id, icon: Icon }) => (
              <button
                key={id}
                data-profile-link
                type="button"
                className={buttonClass}
                onClick={() =>
                  go(id === "account" ? "/profile" : `/profile?tab=${id}`)
                }
              >
                <Icon size={18} aria-hidden="true" />
                {t(`profile.tabs.${id}`)}
              </button>
            ))}
            <button
              data-profile-link
              type="button"
              className={buttonClass}
              onClick={() => go("/settings")}
            >
              <Settings size={18} aria-hidden="true" />
              {t("Navbar.ProfileDropdown.settings")}
            </button>
          </div>
          <div className="mt-2 border-t border-border-subtle px-2 py-3">
            <LanguageSwitcher />
          </div>
          <div className="border-t border-border-subtle pt-2">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                void logout();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-status-danger transition-colors hover:bg-status-danger/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <LogOut size={18} aria-hidden="true" />
              {t("Navbar.ProfileDropdown.logout")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
