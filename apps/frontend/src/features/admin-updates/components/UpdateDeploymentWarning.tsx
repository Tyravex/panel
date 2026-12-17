import { TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { PanelUpdateInstallation } from "@shared/types";
import { panelUpdatesPath } from "../config/navigation";
import { deploymentPhase } from "../model/deployment-state";
import { operationTone } from "../model/presentation";
import { updateButton } from "./UpdateSurface";

export function UpdateDeploymentWarning({
  row,
}: {
  row?: PanelUpdateInstallation;
}) {
  const { t } = useTranslation();
  // Completed deployments belong in history. Keep unresolved failures visible
  // while the workspace continues to handle active installation progress.
  if (
    !row ||
    (row.status !== "FAILED" &&
      !["ROLLED_BACK", "RECOVERY_REQUIRED"].includes(row.phase))
  )
    return null;

  return (
    <section
      role="alert"
      className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 ${operationTone(row)}`}
    >
      <TriangleAlert size={20} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {t(`panelUpdates.deployment.phases.${deploymentPhase(row)}`)}
          <span className="ml-2 font-mono text-sm">{row.version}</span>
        </p>
        {row.error && (
          <p className="mt-1 text-sm">
            {t(`panelUpdates.installErrors.${row.error}`, {
              defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
            })}
          </p>
        )}
      </div>
      <Link
        className={updateButton}
        to={`${panelUpdatesPath}?operation=${row.id}`}
      >
        {t("panelUpdates.workspace.deploymentDetails")}
      </Link>
    </section>
  );
}
