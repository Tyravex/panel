import { useTranslation } from "react-i18next";
import { settingsTabs, type SettingsTab } from "../config/settingsTabs";
export function SettingsNavigation({
  active,
  onSelect,
}: {
  active: SettingsTab;
  onSelect: (tab: SettingsTab) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("userSettings.navigation")}
      className="grid grid-cols-2 gap-2 rounded-2xl border border-border-subtle bg-surface p-2 sm:flex sm:flex-wrap"
    >
      {settingsTabs.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={active === id ? "page" : undefined}
          onClick={() => onSelect(id)}
          className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${active === id ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
        >
          <Icon size={18} />
          {t(`userSettings.tabs.${id}`)}
        </button>
      ))}
    </nav>
  );
}
