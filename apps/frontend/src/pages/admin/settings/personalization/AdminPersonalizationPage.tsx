import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { PersonalizationOverview } from "@/features/admin-settings/personalization/PersonalizationOverview";
export function AdminPersonalizationPage() {
  return (
    <AdminSettingsLayout activeTab="personalization">
      <PersonalizationOverview />
    </AdminSettingsLayout>
  );
}
