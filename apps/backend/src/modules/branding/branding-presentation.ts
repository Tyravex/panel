import {
  DEFAULT_PANEL_BRANDING,
  normalizePanelFooterLinks,
  requiresPanelAttribution,
  type PanelBranding,
} from '@shared/types';

export interface BrandingRow {
  shortName?: string | null;
  loginBackgroundHash?: string | null;
  loginBackgroundDim?: number;
  footerLinks?: unknown;
  panelName: string;
  logoHash: string | null;
  iconHash: string | null;
  updatedAt: Date | null;
}

export const brandingSelection = {
  shortName: true,
  loginBackgroundHash: true,
  loginBackgroundDim: true,
  footerLinks: true,
  panelName: true,
  logoHash: true,
  iconHash: true,
  updatedAt: true,
} as const;

export function presentBranding(row: BrandingRow | null): PanelBranding {
  if (!row)
    return {
      ...DEFAULT_PANEL_BRANDING,
      footerLinks: DEFAULT_PANEL_BRANDING.footerLinks.map((link) => ({
        ...link,
      })),
    };
  return {
    shortName: row.shortName ?? null,
    loginBackgroundHash: row.loginBackgroundHash ?? null,
    loginBackgroundUrl: row.loginBackgroundHash
      ? `/branding/assets/background/${row.loginBackgroundHash}`
      : null,
    loginBackgroundDim: row.loginBackgroundDim ?? 65,
    footerLinks: normalizePanelFooterLinks(row.footerLinks ?? []) ?? [],
    panelName: row.panelName,
    logoHash: row.logoHash,
    iconHash: row.iconHash,
    logoUrl: row.logoHash ? `/branding/assets/logo/${row.logoHash}` : null,
    iconUrl: row.iconHash ? `/branding/assets/icon/${row.iconHash}` : null,
    showPoweredBy: requiresPanelAttribution(row),
    updatedAt: row.updatedAt?.toISOString() ?? null,
  };
}

export function brandingSnapshot(row: BrandingRow | null) {
  const value = presentBranding(row);
  return {
    ...value,
    footerLinks: value.footerLinks.map((link) => ({ ...link })),
  };
}
