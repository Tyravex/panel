import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { PanelReset } from "@/features/admin-settings/reset/PanelReset";

export function AdminPanelResetPage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const owner = useAuthStore((state) => state.user?.roles.includes("Owner"));
  const { t } = useTranslation();
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="maintenance">
      {owner ? <PanelReset /> : <p role="alert">{t("panelReset.ownerOnly")}</p>}
    </AdminSettingsLayout>
  );
}
