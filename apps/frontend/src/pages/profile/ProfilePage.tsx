import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { Avatar } from "@/shared/ui/Avatar";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { ProfileForm } from "@/features/profile/account/components/ProfileForm";
import { AccountSecurityPanel } from "@/features/profile/security/components/AccountSecurityPanel";
import { AvatarSettings } from "@/features/profile/avatar/components/AvatarSettings";
import { ProfileNavigation } from "@/features/profile/components/ProfileNavigation";
import {
  getProfileTab,
  profileSettingsRedirect,
} from "@/features/profile/config/profileTabs";

export const ProfilePage = () => {
  const { t } = useTranslation(),
    location = useLocation(),
    navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const tab = getProfileTab(location.search, location.hash),
    redirect = profileSettingsRedirect(location.search, location.hash);
  const guard = useUnsavedChanges(false);
  if (redirect) return <Navigate to={redirect} replace />;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-4 rounded-2xl border border-border-subtle bg-gradient-to-r from-primary/10 via-surface to-surface p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {t("profile.title")}
        </p>
        <div className="flex items-center gap-4">
          <Avatar
            src={user?.avatar}
            name={user?.username ?? "U"}
            className="size-16 text-xl"
          />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{user?.username}</h1>
            <p className="truncate text-sm text-text-secondary">
              <PrivateValue kind="email" value={user?.email} />
            </p>
          </div>
        </div>
        <p className="text-sm text-text-secondary">
          {t("profile.description")}
        </p>
        <Link to="/settings" className="inline-block text-sm text-primary">
          {t("userSettings.title")}
        </Link>
      </header>
      <ProfileNavigation
        active={tab}
        onSelect={(next) =>
          guard.requestAction(() =>
            navigate(next === "account" ? "/profile" : `/profile?tab=${next}`),
          )
        }
      />
      <div key={`${user?.id}-${tab}`}>
        {tab === "account" ? (
          <ProfileForm />
        ) : tab === "security" ? (
          <AccountSecurityPanel />
        ) : (
          <AvatarSettings />
        )}
      </div>
    </div>
  );
};
