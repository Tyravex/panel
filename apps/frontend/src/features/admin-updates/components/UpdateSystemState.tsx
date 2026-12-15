import type {
  PanelReleaseStatus,
  PanelUpdateExecutorStatus,
} from "@shared/types";
import { Activity, BellRing, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UpdateFact, UpdateSurface, updateButton } from "./UpdateSurface";
import { PanelExecutorHelp } from "./PanelExecutorHelp";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
export function UpdateSystemState({
  data,
  executor,
}: {
  data?: PanelReleaseStatus;
  executor?: PanelUpdateExecutorStatus;
}) {
  const { t } = useTranslation();
  const enabled = (value?: boolean) =>
    value === undefined
      ? "—"
      : t(value ? "panelUpdates.enabled" : "panelUpdates.disabled");
  return (
    <div className="space-y-5">
      <UpdateSurface
        title={t("panelUpdates.workspace.systemState")}
        icon={Activity}
      >
        <dl className="text-sm">
          <UpdateFact label={t("panelUpdates.workspace.executor")}>
            <span
              className={
                executor?.available ? "text-emerald-400" : "text-amber-300"
              }
            >
              {executor ? (
                <span className="inline-flex items-center gap-2">
                  {t(
                    executor.available
                      ? "panelUpdates.workspace.executorConnected"
                      : "panelUpdates.workspace.executorUnavailable",
                  )}
                  <InfoTip label={t("panelUpdates.workspace.executor")}>
                    {t(`panelUpdates.executor.${executor.reason}`)}
                  </InfoTip>
                </span>
              ) : (
                "—"
              )}
            </span>
          </UpdateFact>
          <UpdateFact label={t("panelUpdates.fields.channel")}>
            {data?.policy
              ? t(`panelUpdates.channels.${data.policy.channel}`)
              : "—"}
          </UpdateFact>
          {(
            [
              "automaticChecks",
              "automaticDownload",
              "automaticInstall",
            ] as const
          ).map((field) => (
            <UpdateFact key={field} label={t(`panelUpdates.fields.${field}`)}>
              {enabled(data?.policy?.[field])}
            </UpdateFact>
          ))}
          {data?.policy && (
            <UpdateFact label={t("panelUpdates.fields.checkIntervalHours")}>
              {data.policy.checkIntervalHours}
            </UpdateFact>
          )}
        </dl>
      </UpdateSurface>
      <UpdateSurface
        title={t("panelUpdates.workspace.safety")}
        icon={ShieldCheck}
      >
        <p className="text-sm leading-6 text-text-secondary">
          {t("panelUpdates.installer.backupHelp")}
        </p>
        <details className="text-sm">
          <summary className="cursor-pointer text-primary">
            {t("panelUpdates.hostHelp.title")}
          </summary>
          <div className="mt-3">
            <PanelExecutorHelp status={executor} />
          </div>
        </details>
      </UpdateSurface>
      {data?.policy?.channel === "testing" && (
        <aside className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm leading-6 text-amber-300">
          <BellRing size={18} className="mb-2" />
          {t("panelUpdates.testingWarning")}
        </aside>
      )}
      <Link className={updateButton} to="/admin/updates/settings">
        {t("panelUpdates.workspace.tabs.settings")}
      </Link>
    </div>
  );
}
