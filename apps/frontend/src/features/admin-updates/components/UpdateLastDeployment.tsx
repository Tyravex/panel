import { Archive, ArrowRight, Check, Clock, Layers3 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  PANEL_UPDATE_STAGES,
  type PanelUpdateInstallation,
} from "@shared/types";
import { panelUpdatesPath } from "../config/navigation";
import {
  durationLabel,
  elapsedSeconds,
  operationTone,
  operationStatusKey,
} from "../model/presentation";
import { UpdateSurface, updateButton } from "./UpdateSurface";
export function UpdateLastDeployment({
  row,
  canReadBackups,
}: {
  row?: PanelUpdateInstallation;
  canReadBackups: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <UpdateSurface
      title={t("panelUpdates.workspace.lastDeployment")}
      icon={Layers3}
    >
      {!row ? (
        <p className="text-sm text-text-secondary">
          {t("panelUpdates.installer.empty")}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className={`rounded-xl border p-3 ${operationTone(row)}`}>
                <Layers3 size={22} />
              </span>
              <div>
                <h3 className="flex flex-wrap items-center gap-2 font-mono font-semibold">
                  {row.previousVersion ?? "—"}
                  <ArrowRight size={16} />
                  {row.version}
                </h3>
                <p className="mt-1 text-xs text-text-secondary">
                  {new Date(row.createdAt).toLocaleString(
                    i18n.resolvedLanguage,
                  )}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs ${operationTone(row)}`}
            >
              {t(operationStatusKey(row))}
            </span>
          </div>
          <ol className="grid grid-cols-2 gap-3 rounded-xl bg-background/50 p-4 text-xs sm:grid-cols-4 xl:grid-cols-7">
            {PANEL_UPDATE_STAGES.map((stage) => (
              <li key={stage} className="space-y-2">
                <span
                  className={`flex size-6 items-center justify-center rounded-full border ${row.completedStages?.includes(stage) ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400" : "border-border-subtle text-text-secondary"}`}
                >
                  {row.completedStages?.includes(stage) ? (
                    <Check size={14} />
                  ) : (
                    <span>·</span>
                  )}
                </span>
                <span className="block text-text-secondary">
                  {t(`panelUpdates.deployment.stages.${stage}`)}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <span className="mr-auto inline-flex items-center gap-2 text-xs text-text-secondary">
              <Clock size={14} />
              {t("panelUpdates.workspace.duration")}:{" "}
              {durationLabel(elapsedSeconds(row))}
            </span>
            <Link
              className={updateButton}
              to={`${panelUpdatesPath}?operation=${row.id}`}
            >
              {t("panelUpdates.workspace.deploymentDetails")}
            </Link>
            {row.backupId && canReadBackups && (
              <Link
                className={updateButton}
                to="/admin/settings/system/backups"
              >
                <Archive size={15} />
                {t("panelUpdates.installer.openBackups")}
              </Link>
            )}
          </div>
        </>
      )}
    </UpdateSurface>
  );
}
