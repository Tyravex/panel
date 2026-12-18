import type { PanelBranding } from "./branding.types";

export const PANEL_BRANDING_HISTORY_PAGE_LIMIT = 30;
export type PanelBrandingHistoryReason = "INITIAL" | "UPDATE" | "RESTORE";

export interface PanelBrandingHistoryEntry {
  id: string;
  createdAt: string;
  actorId: number | null;
  reason: PanelBrandingHistoryReason;
  restoredFromId: string | null;
  branding: PanelBranding;
  isCurrent: boolean;
}

export interface PanelBrandingHistoryPage {
  items: PanelBrandingHistoryEntry[];
  nextCursor: string | null;
  currentUpdatedAt: string | null;
}

export interface RestorePanelBrandingHistory {
  expectedUpdatedAt: string | null;
}
