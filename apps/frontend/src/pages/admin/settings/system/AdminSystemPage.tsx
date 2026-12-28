import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { SystemOverview } from "@/features/admin-settings/system/components/SystemOverview";
export function AdminSystemPage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="system">
      <SystemOverview
        permissions={user?.permissions ?? []}
        sessionKey={`${user?.id}:${version}`}
      />
    </AdminSettingsLayout>
  );
}
