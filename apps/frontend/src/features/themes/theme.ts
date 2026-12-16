import type { CSSProperties } from "react";
import { THEME_COLOR_KEYS as colorKeys } from "@shared/types";
import type { ThemeTokens } from "@shared/types";
export { THEME_COLOR_KEYS as colorKeys } from "@shared/types";
export type { ThemeTokens, PanelTheme, AvailableThemes } from "@shared/types";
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
