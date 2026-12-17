import type {
  PanelReleaseStatus,
  PanelUpdateInstallation,
} from "@shared/types";
export function releasePresentation(data?: PanelReleaseStatus, failed = false) {
  if (failed || data?.error) return "unavailable";
  if (data?.checking) return "checking";
  if (data?.installation === "development") return "development";
  if (data?.updateAvailable) return "available";
  if (!data?.checkedAt || !data.latest) return "unchecked";
  if (data.eligibility === "IGNORED" || data.eligibility === "PINNED")
    return "restricted";
  return data.latest.version === data.current.version
    ? "current"
    : "restricted";
}
export function elapsedSeconds(row: PanelUpdateInstallation) {
  if (!row.finishedAt) return null;
  const duration = Date.parse(row.finishedAt) - Date.parse(row.createdAt);
  return Number.isFinite(duration) && duration >= 0
    ? Math.round(duration / 1000)
    : null;
}
export function durationLabel(seconds: number | null) {
  if (seconds === null) return "—";
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? hours + ":" : ""}${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
export function operationTone(row: PanelUpdateInstallation) {
  // Recovery outcomes take precedence over the generic command status.
  if (["ROLLING_BACK", "ROLLED_BACK", "RECOVERY_REQUIRED"].includes(row.phase))
    return "text-amber-300 border-amber-500/25 bg-amber-500/10";
  if (row.status === "FAILED")
    return "text-rose-400 border-rose-500/25 bg-rose-500/10";
  if (row.status === "UNKNOWN")
    return "text-amber-300 border-amber-500/25 bg-amber-500/10";
  if (
    row.status === "SUCCEEDED" &&
    (row.operation !== "INSTALL" || row.healthVerified)
  )
    return "text-emerald-400 border-emerald-500/25 bg-emerald-500/10";
  return "text-primary border-primary/25 bg-primary/10";
}
export function operationStatusKey(row: PanelUpdateInstallation) {
  if (["ROLLING_BACK", "ROLLED_BACK", "RECOVERY_REQUIRED"].includes(row.phase))
    return `panelUpdates.deployment.phases.${row.phase}`;
  if (row.status === "FAILED") return "panelUpdates.installer.phases.FAILED";
  return row.operation === "INSTALL" &&
    row.status === "SUCCEEDED" &&
    !row.healthVerified
    ? "panelUpdates.deployment.phases.HEALTH_CHECK"
    : `panelUpdates.installer.status.${row.status}`;
}
