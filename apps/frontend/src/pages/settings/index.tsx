import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { NotificationSettings } from "@/features/notifications/components/NotificationSettings";
import { ThemeSelector } from "@/features/themes/ThemeSelector";
import { ServiceAppearanceSettings } from "@/features/user-settings/appearance/components/ServiceAppearanceSettings";
import { SessionTimeoutSettings } from "@/features/user-settings/session/components/SessionTimeoutSettings";
import { SettingsNavigation } from "@/features/user-settings/components/SettingsNavigation";
import { getSettingsTab } from "@/features/user-settings/config/settingsTabs";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
export const SettingsPage = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const guard = useUnsavedChanges(false);
  const tab = getSettingsTab(params.toString());
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
        <h1 className="text-2xl font-bold">{t("userSettings.title")}</h1>
        <p className="text-sm text-text-secondary">
          {t("userSettings.description")}
        </p>
        <Link to="/profile" className="inline-block text-sm text-primary">
          {t("profile.title")}
        </Link>
      </header>
      <SettingsNavigation
        active={tab}
        onSelect={(next) =>
          guard.requestAction(() =>
            setParams(next === "notifications" ? {} : { tab: next }),
          )
        }
      />
      <div key={tab}>
        {tab === "notifications" ? (
          <NotificationSettings />
        ) : tab === "session" ? (
          <SessionTimeoutSettings />
        ) : tab === "appearance" ? (
          <div className="space-y-6">
            <ThemeSelector />
            <ServiceAppearanceSettings />
          </div>
        ) : (
          <Link
            className="inline-flex rounded-xl border border-border-subtle bg-surface px-5 py-3 text-primary"
            to="/settings/egg-tags"
          >
            {t("eggs.myEggTags")}
          </Link>
        )}
      </div>
    </div>
  );
};
