import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountsOverview } from "@/features/admin-settings/accounts/AccountsOverview";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
export function AdminAccountsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion),
    permissions = user?.permissions ?? [];
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="accounts">
      {permissions.includes("security:read") && (
        <Link
          className="mb-4 inline-flex rounded-lg border border-border px-3 py-2 text-sm text-primary"
          to="/admin/settings/accounts/login-methods"
        >
          {t("auth.loginMethods.title")}
        </Link>
      )}
      <AccountsOverview
        permissions={permissions}
        sessionKey={`${user?.id}:${session}`}
      />
    </AdminSettingsLayout>
  );
}
