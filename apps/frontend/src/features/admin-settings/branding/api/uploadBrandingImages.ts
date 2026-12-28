import type { PanelBranding } from "@shared/types";
import type { BrandingDraft } from "../lib/brandingDraftMerge";
import { brandingSettingsApi } from "./brandingSettings.api";

export async function uploadBrandingImages(
  baseline: PanelBranding,
  images: BrandingDraft["images"],
  signal: AbortSignal,
  currentSession: () => boolean,
) {
  const logoHash =
    images.logo instanceof File
      ? await brandingSettingsApi.upload("logo", images.logo, signal)
      : images.logo === null
        ? null
        : baseline.logoHash;
  // Each request captures current cookies, so stop before starting the next request.
  if (!currentSession()) return null;
  const iconHash =
    images.icon instanceof File
      ? await brandingSettingsApi.upload("icon", images.icon, signal)
      : images.icon === null
        ? null
        : baseline.iconHash;
  if (!currentSession()) return null;
  const loginBackgroundHash =
    images.background instanceof File
      ? await brandingSettingsApi.upload(
          "background",
          images.background,
          signal,
        )
      : images.background === null
        ? null
        : (baseline.loginBackgroundHash ?? null);
  if (!currentSession()) return null;

  return { logoHash, iconHash, loginBackgroundHash };
}
