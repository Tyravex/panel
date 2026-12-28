import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountPageLayout } from "@/layouts/account/AccountPageLayout";
import { AccountActivity } from "@/features/profile/activity/components/AccountActivity";
export function AccountActivityPage() {
  const { t } = useTranslation();
  const id = useAuthStore((s) => s.user?.id),
    version = useAuthStore((s) => s.sessionVersion);
  return (
    <AccountPageLayout
      title={t("profile.workspace.activity")}
      description={t("profile.account.activityDescription")}
    >
      <AccountActivity key={`${id}:${version}`} />
    </AccountPageLayout>
  );
}
