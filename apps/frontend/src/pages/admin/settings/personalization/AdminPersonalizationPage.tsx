import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { PersonalizationOverview } from "@/features/admin-settings/personalization/PersonalizationOverview";
export function AdminPersonalizationPage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  return (
    <AdminSettingsLayout permissions={permissions} activeTab="personalization">
      <PersonalizationOverview />
    </AdminSettingsLayout>
  );
}
