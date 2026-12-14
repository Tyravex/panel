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
export interface PanelUpdateProgress {
  previousVersion?: string;
  completedStages?: PanelUpdateStage[];
  events?: PanelUpdateEvent[];
  lastContact?: string;
  pendingMigrations?: number;
  bytesReceived?: number;
  bytesTotal?: number;
  healthVerified?: boolean;
  verifiedCommit?: string;
}
