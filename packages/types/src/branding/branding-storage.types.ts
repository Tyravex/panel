export const PANEL_BRANDING_STORAGE_DEFAULT_BYTES = 100 * 1024 * 1024;
export const PANEL_BRANDING_STORAGE_MIN_BYTES = 5 * 1024 * 1024;
export const PANEL_BRANDING_STORAGE_MAX_BYTES = 1024 * 1024 * 1024;
export const PANEL_BRANDING_STORAGE_GRACE_HOURS = 24;

/** Storage accounting contains aggregates only, never host filesystem paths. */
export interface PanelBrandingStorageOverview {
  quotaBytes: number;
  usedBytes: number;
  assetCount: number;
  referencedBytes: number;
  referencedCount: number;
  reclaimableBytes: number;
  reclaimableCount: number;
  gracePeriodHours: number;
}

export interface PanelBrandingCleanupResult extends PanelBrandingStorageOverview {
  deletedBytes: number;
  deletedCount: number;
}
