import { DEFAULT_PANEL_NAME } from "./branding.types";

export interface PanelAttributionSource {
  panelName: string;
  shortName?: string | null;
  logoHash?: string | null;
  iconHash?: string | null;
  loginBackgroundHash?: string | null;
  logoUrl?: string | null;
  iconUrl?: string | null;
  loginBackgroundUrl?: string | null;
}

/** Shared by the public API, live footer and unsaved branding preview. */
export function requiresPanelAttribution(
  branding: PanelAttributionSource,
): boolean {
  const isCustomName = (value: string | null | undefined) =>
    !!value?.trim() &&
    value.trim().toLowerCase() !== DEFAULT_PANEL_NAME.toLowerCase();
  return (
    isCustomName(branding.panelName) ||
    isCustomName(branding.shortName) ||
    !!(
      branding.logoHash ||
      branding.iconHash ||
      branding.loginBackgroundHash ||
      branding.logoUrl ||
      branding.iconUrl ||
      branding.loginBackgroundUrl
    )
  );
}
