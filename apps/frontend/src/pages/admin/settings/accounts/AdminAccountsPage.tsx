import { useAuthStore } from "@/app/store/auth.store";
import { AccountsOverview } from "@/features/admin-settings/accounts/AccountsOverview";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
export function AdminAccountsPage() {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion),
    permissions = user?.permissions ?? [];
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="accounts">
      <AccountsOverview
        permissions={permissions}
        sessionKey={`${user?.id}:${session}`}
      />
    </AdminSettingsLayout>
  );
}
