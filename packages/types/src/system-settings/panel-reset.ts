export const PANEL_RESET_GROUPS = [
  "accounts",
  "infrastructure",
  "services",
  "eggs",
  "plugins",
  "appearance",
  "history",
] as const;
export type PanelResetGroup = (typeof PANEL_RESET_GROUPS)[number];
export type PanelResetMode = "selective" | "full";
export interface PanelResetSelection {
  mode: PanelResetMode;
  keep: PanelResetGroup[];
}
export interface PanelResetPlugin {
  id: string;
  version: string | null;
  schema: string | null;
  retained: boolean;
  orphaned: boolean;
  tables: { name: string; count: number }[];
}
export interface PanelResetPlan extends PanelResetSelection {
  id: string;
  expiresAt: string;
  effectiveKeep: PanelResetGroup[];
  tables: {
    name: string;
    count: number;
    retained: boolean;
    ownerOnly?: boolean;
  }[];
  blockers: string[];
  plugins?: PanelResetPlugin[];
  unknownPluginSchemas?: string[];
  confirmation: string;
  mfaRequired: boolean;
}
export interface PanelResetProgress {
  id: string;
  mode: PanelResetMode;
  status: "RESET_RUNNING" | "RESET_DB_DONE" | "RESET_DONE" | "RESET_FAILED";
  phase: string;
  errorCode?: string;
  backupId?: string;
}
