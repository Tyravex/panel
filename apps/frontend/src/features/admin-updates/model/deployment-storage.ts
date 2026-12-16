import {
  PANEL_UPDATE_STAGES,
  type PanelUpdateInstallation,
} from "@shared/types";
import { isActiveInstallation } from "./deployment-state";

export const publicDeploymentKey = "tyravex-update-recovery-v1";
const lifetime = 24 * 60 * 60 * 1000;
const key = (actor: number) => `tyravex-update-${actor}-v1`;
/** Persist only release/progress facts needed to render recovery while the API is unavailable. */
export function publicSnapshot(row: PanelUpdateInstallation) {
  return {
    id: row.id,
    version: row.version,
    previousVersion: row.previousVersion,
    status: row.status,
    phase: row.phase,
    operation: "INSTALL" as const,
    progress: row.progress,
    completedStages: row.completedStages,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
    healthVerified: row.healthVerified,
    savedAt: Date.now(),
  };
}
export function rememberDeployment(
  actor: number | undefined,
  row: PanelUpdateInstallation,
) {
  if (actor === undefined || row.operation !== "INSTALL") return;
  try {
    const snapshot = publicSnapshot(row);
    localStorage.setItem(key(actor), JSON.stringify(snapshot));
    // The offline page receives public release facts only, never account or credential data.
    if (isActiveInstallation(row))
      localStorage.setItem(publicDeploymentKey, JSON.stringify(snapshot));
    else localStorage.removeItem(publicDeploymentKey);
    navigator.serviceWorker?.controller?.postMessage({
      type: "TYRAVEX_UPDATE_RECOVERY",
      active: isActiveInstallation(row),
    });
  } catch {
    /* Storage restrictions must not interrupt an installation. */
  }
}
export function recalledDeployment(
  actor: number | undefined,
): PanelUpdateInstallation | undefined {
  if (actor === undefined) return;
  try {
    const raw = JSON.parse(localStorage.getItem(key(actor)) ?? "null");
    if (
      !raw ||
      typeof raw.savedAt !== "number" ||
      raw.savedAt > Date.now() ||
      Date.now() - raw.savedAt > lifetime ||
      !/^[a-f0-9-]{36}$/.test(raw.id) ||
      !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(raw.version) ||
      !["PENDING", "RUNNING", "UNKNOWN"].includes(raw.status) ||
      !/^[A-Z_]{1,40}$/.test(raw.phase) ||
      !Number.isFinite(raw.progress)
    )
      return;
    // Local storage is an untrusted display hint; only fresh server evidence may confirm completion.
    return {
      id: raw.id,
      version: raw.version,
      previousVersion:
        typeof raw.previousVersion === "string"
          ? raw.previousVersion.slice(0, 60)
          : undefined,
      operation: "INSTALL",
      status: raw.status,
      phase: raw.phase,
      progress: Math.max(0, Math.min(99, raw.progress)),
      completedStages: PANEL_UPDATE_STAGES.filter((stage) =>
        raw.completedStages?.includes(stage),
      ),
      createdAt: new Date(raw.savedAt).toISOString(),
      finishedAt: null,
      error: null,
      plan: null,
      healthVerified: false,
    };
  } catch {
    return;
  }
}
