import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { LoginMethodSettings } from "@/features/admin-settings/accounts/LoginMethodSettings";
export function AdminLoginMethodsPage() {
  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  return (
    <AdminSettingsLayout
      permissions={user?.permissions ?? []}
      activeTab="accounts"
    >
      <LoginMethodSettings key={`${user?.id}:${version}`} />
    </AdminSettingsLayout>
  );
}
