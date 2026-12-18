import { expect, it } from "vitest";
import {
  contrastRatio,
  paletteHex,
  relativeLuminance,
  themeContrast,
} from "../contrast";
import { colorKeys, type ThemeTokens } from "../../theme";

it("calculates the WCAG sRGB luminance and known contrast references", () => {
  expect(relativeLuminance("#000000")).toBe(0);
  expect(relativeLuminance("#ffffff")).toBe(1);
  expect(relativeLuminance("#ff0000")).toBeCloseTo(0.2126, 8);
  expect(relativeLuminance("#0a0a0a")).toBeCloseTo(0.003035269835488375, 10);
  expect(contrastRatio("#000", "#fff")).toBe(21);
  expect(contrastRatio("#fff", "#000")).toBe(21);
  expect(contrastRatio("#123456", "#123456")).toBe(1);
  expect(contrastRatio("#ff0000", "#ffffff")).toBeCloseTo(
    3.9984767707539985,
    8,
  );
});
it("rejects unsupported CSS/alpha values instead of reporting a false valid ratio", () => {
  for (const value of [
    "transparent",
    "rgb(0,0,0)",
    "#00000080",
    "#12",
    "url(https://example.invalid)",
  ])
    expect(contrastRatio(value, "#ffffff")).toBeNull();
  expect(paletteHex("#AbC")).toBe("#aabbcc");
});
it("checks the actual text/button/icon pairs against raw 4.5 and 3 thresholds", () => {
  const tokens = {
    ...Object.fromEntries(colorKeys.map((key) => [key, "#ffffff"])),
    radius: 12,
    textPrimary: "#777777",
    textSecondary: "#767676",
  } as ThemeTokens;
  const checks = themeContrast(tokens);
  expect(checks).toHaveLength(10);
  for (const background of ["background", "surface", "surfaceElevated"]) {
    expect(
      checks.find((check) => check.id === `textPrimary.${background}`),
    ).toMatchObject({ passed: false, minimum: 4.5 });
    expect(
      checks.find((check) => check.id === `textSecondary.${background}`),
    ).toMatchObject({ passed: true, minimum: 4.5 });
  }
  expect(
    checks.find((check) => check.id === "whiteButtonText.primary"),
  ).toMatchObject({ minimum: 4.5, passed: false, ratio: 1 });
  expect(checks.find((check) => check.id === "primary.surface")).toMatchObject({
    minimum: 3,
    passed: false,
    ratio: 1,
  });
});
