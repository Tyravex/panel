import { isAxiosError } from "axios";
import {
  PANEL_UPDATE_STAGES,
  type PanelUpdateInstallation,
  type PanelUpdateStage,
} from "@shared/types";

export const isActiveInstallation = (row?: PanelUpdateInstallation | null) =>
  !!row &&
  row.operation === "INSTALL" &&
  ["PENDING", "RUNNING", "UNKNOWN"].includes(row.status);
/** Gateway failures during backend replacement mean reconnecting, not a confirmed installation failure. */
export function temporaryDisconnect(error: unknown) {
  return (
    isAxiosError(error) &&
    (!error.response || [408, 502, 503, 504].includes(error.response.status))
  );
}
export function deploymentPhase(
  row: PanelUpdateInstallation,
  disconnected = false,
): string {
  if (disconnected && isActiveInstallation(row)) return "RECONNECTING";
  if (row.phase === "SUCCEEDED")
    return row.healthVerified ? "COMPLETED" : "HEALTH_CHECK";
  if (row.phase === "ROLLED_BACK" || row.phase === "RECOVERY_REQUIRED")
    return row.phase;
  if (row.status === "FAILED") return "FAILED";
  return (
    (
      {
        QUEUED: "BACKUP",
        DISPATCHING: "INSTALLING",
        PREPARING: "INSTALLING",
        STOPPING: "RESTARTING",
        STARTING: "RESTARTING",
        HEALTHCHECK: "HEALTH_CHECK",
      } as Record<string, string>
    )[row.phase] ?? row.phase
  );
}
export function currentStage(row: PanelUpdateInstallation): PanelUpdateStage {
  return (
    (
      {
        QUEUED: "backup",
        BACKUP: "backup",
        DOWNLOADING: "download",
        VERIFYING: "verify",
        DISPATCHING: "install",
        PREPARING: "install",
        STOPPING: "restart",
        MIGRATING: "migrate",
        STARTING: "restart",
        HEALTHCHECK: "health",
      } as Record<string, PanelUpdateStage>
    )[row.phase] ?? "health"
  );
}
export function stageProgress(row: PanelUpdateInstallation) {
  // Only authenticated health confirmation can complete the deployment.
  if (row.status === "SUCCEEDED" && row.healthVerified) return 100;
  return Math.min(
    99,
    Math.max(
      0,
      Math.floor(
        ((row.completedStages?.filter((stage) =>
          PANEL_UPDATE_STAGES.includes(stage),
        ).length ?? 0) /
          PANEL_UPDATE_STAGES.length) *
          100,
      ),
    ),
  );
}
