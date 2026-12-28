import { isAxiosError } from "axios";

export function brandingErrorKey(error: unknown): string {
  const code = isAxiosError(error) ? error.response?.data?.message : undefined;
  if (code === "BRANDING_MIGRATION_REQUIRED") return "migrationRequired";
  if (code === "BRANDING_SETTINGS_CHANGED") return "conflict";
  if (code === "INVALID_BRANDING_IMAGE") return "invalidImage";
  if (code === "INVALID_PANEL_NAME") return "invalidName";
  if (code === "INVALID_SHORT_NAME") return "invalidShortName";
  if (code === "INVALID_BRANDING_LINKS") return "invalidLinks";
  if (code === "BRANDING_ASSET_NOT_FOUND") return "history.assetMissing";
  if (code === "BRANDING_STORAGE_QUOTA_EXCEEDED")
    return "storage.quotaExceeded";
  return "error";
}
