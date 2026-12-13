import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsSummaryCard } from "../components/SettingsSummaryCard";

export const panelResetPath = "/admin/settings/maintenance/reset";
export function ResetEntry() {
  const { t } = useTranslation();
  return (
    <SettingsSummaryCard
      title={t("panelReset.title")}
      description={t("panelReset.entryHelp")}
      icon={RotateCcw}
      actions={
        <Link
          className="rounded-xl border border-red-500/40 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10"
          to={panelResetPath}
        >
          {t("panelReset.open")}
        </Link>
      }
    >
      <p>{t("panelReset.ownerOnly")}</p>
    </SettingsSummaryCard>
  );
}
