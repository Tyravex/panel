import { useTranslation } from "react-i18next";
import { profileTabs, type ProfileTab } from "../config/profileTabs";
export function ProfileNavigation({
  active,
  onSelect,
}: {
  active: ProfileTab;
  onSelect: (tab: ProfileTab) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("profile.navigation")}
      className="grid grid-cols-3 gap-2 rounded-2xl border border-border-subtle bg-surface p-2 sm:flex"
    >
      {profileTabs.map(({ id, icon: Icon }) => (
        <button
          type="button"
          key={id}
          aria-current={active === id ? "page" : undefined}
          onClick={() => onSelect(id)}
          className={`flex min-w-0 flex-col items-center justify-center gap-2 rounded-xl px-1 py-3 text-[11px] font-semibold transition-colors sm:flex-row sm:px-4 sm:text-sm ${active === id ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-surface-elevated hover:text-text-primary"}`}
        >
          <Icon size={18} aria-hidden="true" />
          {t(`profile.tabs.${id}`)}
        </button>
      ))}
    </nav>
  );
}
