import { expect, it } from "vitest";
import { colorKeys, themeStyle, type ThemeTokens } from "../theme";
const tokens = {
  ...Object.fromEntries(colorKeys.map((key) => [key, "#7791ff"])),
  radius: 16,
} as ThemeTokens;
it("maps a palette to a closed set of semantic CSS variables", () => {
  const style = themeStyle(tokens) as Record<string, string>;
  expect(style["--color-background"]).toBe("#7791ff");
  expect(style["--color-status-danger"]).toBe("#7791ff");
  expect(style["--radius-2xl"]).toBe("16px");
  expect(Object.keys(style)).toHaveLength(14);
});
it("rejects CSS injection and unsupported radius values", () => {
  expect(
    themeStyle({ ...tokens, primary: "url(https://example.com)" }),
  ).toEqual({});
  expect(themeStyle({ ...tokens, radius: 100 })).toEqual({});
});
