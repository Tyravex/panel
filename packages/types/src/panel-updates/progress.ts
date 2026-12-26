import type { PanelUpdatePluginConflict } from "./plugin-compatibility";

export const PANEL_UPDATE_STAGES = [
  "download",
  "verify",
  "backup",
  "install",
  "migrate",
  "restart",
  "health",
] as const;
export type PanelUpdateStage = (typeof PANEL_UPDATE_STAGES)[number];
export interface PanelUpdateEvent {
  phase: string;
  at: number;
  level: "info" | "success" | "warning" | "error";
}
/** Report observed stages and counters; elapsed time alone cannot establish progress or success. */
export interface PanelUpdateProgress {
  pluginConflicts?: PanelUpdatePluginConflict[];
  previousVersion?: string;
  completedStages?: PanelUpdateStage[];
  events?: PanelUpdateEvent[];
  lastContact?: string;
  pendingMigrations?: number;
  bytesReceived?: number;
  bytesTotal?: number;
  /** Set from verified updater evidence, never inferred from reaching the restart phase. */
  healthVerified?: boolean;
  verifiedCommit?: string;
}
