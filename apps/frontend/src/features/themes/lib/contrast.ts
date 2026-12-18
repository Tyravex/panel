import type { ThemeTokens } from "../theme";

/** Only opaque palette colors are measured; arbitrary CSS and alpha colors are outside this editor's contract. */
export function paletteHex(value: string): string | null {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value))
    return `#${[...value.slice(1)].map((part) => part + part).join("")}`.toLowerCase();
  return null;
}

export function relativeLuminance(color: string): number | null {
  const hex = paletteHex(color);
  if (!hex) return null;
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(
  foreground: string,
  background: string,
): number | null {
  const front = relativeLuminance(foreground),
    back = relativeLuminance(background);
  return front === null || back === null
    ? null
    : (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
}

type ThemeColor = Exclude<keyof ThemeTokens, "radius">;
type ContrastPair = {
  id: string;
  foreground: ThemeColor | "whiteButtonText";
  background: ThemeColor;
  minimum: 4.5 | 3;
};
const textSurfaces = ["background", "surface", "surfaceElevated"] as const;
const pairs: readonly ContrastPair[] = [
  ...(["textPrimary", "textSecondary"] as const).flatMap((foreground) =>
    textSurfaces.map((background) => ({
      id: `${foreground}.${background}`,
      foreground,
      background,
      minimum: 4.5 as const,
    })),
  ),
  // Both button styles exist in the panel: white text and the theme background color on primary.
  {
    id: "whiteButtonText.primary",
    foreground: "whiteButtonText",
    background: "primary",
    minimum: 4.5,
  },
  {
    id: "background.primary",
    foreground: "background",
    background: "primary",
    minimum: 4.5,
  },
  {
    id: "primary.background",
    foreground: "primary",
    background: "background",
    minimum: 3,
  },
  {
    id: "primary.surface",
    foreground: "primary",
    background: "surface",
    minimum: 3,
  },
];

export function themeContrast(tokens: ThemeTokens) {
  return pairs.map((pair) => {
    const foregroundColor =
      pair.foreground === "whiteButtonText"
        ? "#ffffff"
        : tokens[pair.foreground];
    const backgroundColor = tokens[pair.background];
    const ratio = contrastRatio(foregroundColor, backgroundColor);
    return {
      ...pair,
      foregroundColor,
      backgroundColor,
      ratio,
      passed: ratio !== null && ratio >= pair.minimum,
    };
  });
}
