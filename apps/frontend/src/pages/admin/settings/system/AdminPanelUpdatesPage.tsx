import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PanelUpdates } from "@/features/admin-settings/updates/PanelUpdates";
export function AdminPanelUpdatesPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <Link className="text-primary" to="/admin/settings/system">
        {t("adminSettings.title")}
      </Link>
      <PanelUpdates />
    </div>
  );
}
