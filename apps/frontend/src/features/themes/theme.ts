import type { CSSProperties } from "react";
export const colorKeys = [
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
export type ThemeTokens = Record<(typeof colorKeys)[number], string> & {
  radius: number;
};
export interface PanelTheme {
  id: string;
  key: string;
  name: string;
  description?: string;
  source: string;
  tokens: ThemeTokens;
  isEnabled: boolean;
  userSelectable: boolean;
  version: number;
}
export interface AvailableThemes {
  themes: PanelTheme[];
  selectedThemeId: string | null;
  effective: PanelTheme;
  defaultTheme: PanelTheme;
}
const variables = [
  "background",
  "surface",
  "surface-elevated",
  "border-subtle",
  "primary",
  "accent",
  "text-primary",
  "text-secondary",
  "status-success",
  "status-warning",
  "status-danger",
];
export function themeStyle(tokens: ThemeTokens): CSSProperties {
  if (
    !tokens ||
    colorKeys.some((key) => !/^#[a-f0-9]{6}$/i.test(tokens[key])) ||
    !Number.isInteger(tokens.radius) ||
    tokens.radius < 0 ||
    tokens.radius > 24
  )
    return {};
  return {
    ...Object.fromEntries(
      colorKeys.map((key, index) => [
        `--color-${variables[index]}`,
        tokens[key],
      ]),
    ),
    "--radius-lg": `${Math.max(0, tokens.radius - 8)}px`,
    "--radius-xl": `${Math.max(0, tokens.radius - 4)}px`,
    "--radius-2xl": `${tokens.radius}px`,
  } as CSSProperties;
}
