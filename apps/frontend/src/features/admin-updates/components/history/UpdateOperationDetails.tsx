import { Archive, ArrowUpRight, Layers3 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { PanelUpdateInstallation } from "@shared/types";
import { panelUpdatesPath } from "../../config/navigation";
import { operationStatusKey, operationTone } from "../../model/presentation";
import { UpdateFact, UpdateSurface, updateButton } from "../UpdateSurface";

export function UpdateOperationDetails({
  row,
  canReadBackups,
}: {
  row: PanelUpdateInstallation;
  canReadBackups: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <UpdateSurface
      title={t("panelUpdates.workspace.deploymentDetails")}
      icon={Layers3}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border-subtle bg-background/50 p-4">
        <div className="min-w-0">
          <h3 className="break-words text-sm font-semibold">
            {t(`panelUpdates.installer.operations.${row.operation}`)} ·{" "}
            {row.version}
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            {t("panelUpdates.workspace.history.created")}:{" "}
            <time dateTime={row.createdAt}>
              {new Date(row.createdAt).toLocaleString(i18n.resolvedLanguage)}
            </time>
          </p>
        </div>
        <span
          className={`max-w-full rounded-lg border px-2 py-1 text-xs ${operationTone(row)}`}
        >
          {t(operationStatusKey(row))}
        </span>
      </div>
      <dl className="text-sm">
        <UpdateFact label={t("panelUpdates.deployment.operation")}>
          <code className="break-all text-xs">{row.id}</code>
        </UpdateFact>
        <UpdateFact label={t("panelUpdates.workspace.history.finished")}>
          {row.finishedAt
            ? new Date(row.finishedAt).toLocaleString(i18n.resolvedLanguage)
            : "—"}
        </UpdateFact>
        {row.plan && (
          <UpdateFact label={t("panelUpdates.workspace.history.migrations")}>
            {row.plan.pendingMigrations.length}
          </UpdateFact>
        )}
      </dl>
      {(row.operation === "INSTALL" || (row.backupId && canReadBackups)) && (
        <div className="flex flex-wrap gap-2">
          {row.operation === "INSTALL" && (
            <Link
              className={updateButton}
              to={`${panelUpdatesPath}?operation=${row.id}`}
            >
              <ArrowUpRight size={15} />
              {t("panelUpdates.workspace.history.openDeployment")}
            </Link>
          )}
          {row.backupId && canReadBackups && (
            <Link className={updateButton} to="/admin/settings/system/backups">
              <Archive size={15} />
              {t("panelUpdates.installer.openBackups")}
            </Link>
          )}
        </div>
      )}
      {row.operation !== "INSTALL" && row.status !== "FAILED" && (
        <p className="text-sm text-text-secondary">
          {t(`panelUpdates.installer.phases.${row.phase}`, {
            defaultValue: t("panelUpdates.deployment.pending"),
          })}
        </p>
      )}
      {row.error && (
        <p role="alert" className="text-sm text-amber-300">
          {t(`panelUpdates.installErrors.${row.error}`, {
            defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
          })}
        </p>
      )}
    </UpdateSurface>
  );
}
