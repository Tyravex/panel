import { Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { NotificationSettings } from "@/features/notifications/components/NotificationSettings";
import { ThemeSelector } from "@/features/themes/ThemeSelector";
import { ServiceAppearanceSettings } from "@/features/user-settings/appearance/components/ServiceAppearanceSettings";
import { SessionTimeoutSettings } from "@/features/user-settings/session/components/SessionTimeoutSettings";
import { getSettingsRedirect } from "@/features/user-settings/config/settingsRedirects";
import { AccountPageLayout } from "@/layouts/account/AccountPageLayout";

type Section = "preferences" | "notifications" | "appearance";
export const SettingsPage = ({ section }: { section?: Section }) => {
  const { t } = useTranslation();
  const location = useLocation();
  if (!section)
    return <Navigate to={getSettingsRedirect(location.search)} replace />;
  return (
    <AccountPageLayout
      title={t(`profile.workspace.${section}`)}
      description={t(`profile.workspace.${section}Description`)}
    >
      {section === "notifications" ? (
        <NotificationSettings />
      ) : section === "preferences" ? (
        <SessionTimeoutSettings />
      ) : (
        <>
          <ThemeSelector />
          <ServiceAppearanceSettings />
        </>
      )}
    </AccountPageLayout>
  );
};
