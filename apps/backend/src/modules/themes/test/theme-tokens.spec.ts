import { baseThemeTokens, validateThemeTokens } from '../theme-tokens';
import { validateThemePluginManifest } from '../plugin/theme-plugin-manifest';
describe('Declarative themes', () => {
  it('accepts a complete palette', () =>
    expect(validateThemeTokens(baseThemeTokens)).toEqual(baseThemeTokens));
  it.each([
    { ...baseThemeTokens, primary: 'url(javascript:alert(1))' },
    { ...baseThemeTokens, radius: 25 },
    { ...baseThemeTokens, css: 'body{}' },
    { ...baseThemeTokens, background: null },
  ])('rejects unsafe or unsupported tokens', (tokens) =>
    expect(() => validateThemeTokens(tokens)).toThrow(),
  );
  const manifest = {
    schemaVersion: 1,
    id: 'example.theme',
    type: 'theme',
    version: '1.0.0',
    themes: [{ key: 'aurora', name: 'Aurora', tokens: baseThemeTokens }],
  };
  it('accepts a declarative plugin', () =>
    expect(validateThemePluginManifest(manifest)).toBe(true));
  it.each([
    { ...manifest, script: 'evil.js' },
    { ...manifest, themes: [manifest.themes[0], manifest.themes[0]] },
    {
      ...manifest,
      themes: [{ ...manifest.themes[0], stylesheet: 'evil.css' }],
    },
  ])('rejects executable extensions and duplicate theme keys', (value) =>
    expect(validateThemePluginManifest(value)).toBe(false),
  );
});
