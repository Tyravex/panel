export const THEME_COLOR_KEYS = [
  "background",
  "surface",
  "surfaceElevated",
  "border",
  "primary",
  "accent",
  "textPrimary",
  "textSecondary",
  "success",
  "warning",
  "danger",
] as const;

/** A constrained palette contract; arbitrary CSS is intentionally outside the theme configuration. */
export type ThemeTokens = Record<(typeof THEME_COLOR_KEYS)[number], string> & {
  radius: number;
};

export interface PanelTheme {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  source: string;
  tokens: ThemeTokens;
  isEnabled: boolean;
  userSelectable: boolean;
  version: number;
}

export interface AvailableThemes {
  themes: PanelTheme[];
  selectedThemeId: string | null;
  effective: Pick<PanelTheme, "id" | "name" | "tokens">;
  defaultTheme: Pick<PanelTheme, "id" | "name" | "tokens">;
}
