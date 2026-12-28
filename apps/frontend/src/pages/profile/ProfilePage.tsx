import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountPageLayout } from "@/layouts/account/AccountPageLayout";
import { ProfileForm } from "@/features/profile/account/components/ProfileForm";
import { AccountIdentity } from "@/features/profile/account/components/AccountIdentity";
import { AvatarSettings } from "@/features/profile/avatar/components/AvatarSettings";
import { PasswordChangeForm } from "@/features/profile/security/components/PasswordChangeForm";
import { MfaSettings } from "@/features/profile/security/components/MfaSettings";
import { LoginMethodsCard } from "@/features/profile/security/components/LoginMethodsCard";
import { profileSettingsRedirect } from "@/features/profile/config/profileRedirects";

export const ProfilePage = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const id = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const sessionKey = `${id}:${version}`;
  const redirect = profileSettingsRedirect(location.search, location.hash);
  useEffect(() => {
    if (!location.hash) return;
    document
      .getElementById(location.hash.slice(1))
      ?.scrollIntoView?.({ block: "start" });
  }, [location.hash]);
  if (redirect) return <Navigate to={redirect} replace />;
  return (
    <AccountPageLayout
      title={t("profile.workspace.account")}
      description={t("profile.workspace.accountDescription")}
    >
      <div key={sessionKey} className="space-y-4 lg:space-y-5">
        <AvatarSettings />
        <ProfileForm />
        <AccountIdentity sessionKey={sessionKey} />
        <PasswordChangeForm />
        <MfaSettings sessionKey={sessionKey} />
        <LoginMethodsCard />
      </div>
    </AccountPageLayout>
  );
};
