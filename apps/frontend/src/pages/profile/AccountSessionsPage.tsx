import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountPageLayout } from "@/layouts/account/AccountPageLayout";
import { SessionList } from "@/features/profile/security/components/SessionList";

export function AccountSessionsPage() {
  const { t } = useTranslation();
  const id = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const sessionKey = `${id}:${version}`;
  return (
    <AccountPageLayout
      title={t("profile.workspace.sessions")}
      description={t("profile.security.sessionsHelp")}
    >
      <SessionList key={sessionKey} sessionKey={sessionKey} />
    </AccountPageLayout>
  );
}
