export const DEFAULT_PANEL_NAME = "Tyravex";
export const PANEL_BRANDING_UPLOAD_LIMIT = 5 * 1024 * 1024;
export const PANEL_DOCUMENTATION_URL = "https://github.com/Tyravex/docs";

export type PanelBrandingAssetKind = "logo" | "icon" | "background";
export const panelFooterLinkKinds = [
  "help",
  "documentation",
  "contact",
] as const;
export type PanelFooterLinkKind = (typeof panelFooterLinkKinds)[number];
export interface PanelFooterLink {
  kind: PanelFooterLinkKind;
  url: string;
}

export function createDefaultPanelFooterLinks(): PanelFooterLink[] {
  return [
    { kind: "help", url: "https://github.com/Tyravex/panel/issues" },
    {
      kind: "documentation",
      url: PANEL_DOCUMENTATION_URL,
    },
    { kind: "contact", url: "https://github.com/Tyravex" },
  ];
}

export interface PanelBranding {
  panelName: string;
  shortName: string | null;
  loginBackgroundHash: string | null;
  loginBackgroundUrl: string | null;
  loginBackgroundDim: number;
  footerLinks: PanelFooterLink[];
  logoHash: string | null;
  iconHash: string | null;
  logoUrl: string | null;
  iconUrl: string | null;
  showPoweredBy: boolean;
  updatedAt: string | null;
}

export interface UpdatePanelBranding {
  shortName?: string | null;
  loginBackgroundHash?: string | null;
  loginBackgroundDim?: number;
  footerLinks?: PanelFooterLink[];
  panelName: string;
  logoHash: string | null;
  iconHash: string | null;
  expectedUpdatedAt: string | null;
}

export const DEFAULT_PANEL_BRANDING: PanelBranding = {
  panelName: DEFAULT_PANEL_NAME,
  shortName: DEFAULT_PANEL_NAME,
  loginBackgroundHash: null,
  loginBackgroundUrl: null,
  loginBackgroundDim: 65,
  footerLinks: createDefaultPanelFooterLinks(),
  logoHash: null,
  iconHash: null,
  logoUrl: null,
  iconUrl: null,
  showPoweredBy: false,
  updatedAt: null,
};
