import { validateThemeTokens, type ThemeTokens } from '../theme-tokens';
import {
  isPluginDisplayText,
  isPluginCompatibility,
  type PluginCompatibility,
  isPluginPresentation,
  type PluginPresentation,
} from '@shared/types';

export interface ThemePluginManifest {
  schemaVersion: 1;
  id: string;
  type: 'theme';
  version: string;
  compatibility?: PluginCompatibility;
  presentation?: PluginPresentation;
  name?: string;
  description?: string;
  themes: Array<{
    key: string;
    name: string;
    description?: string;
    tokens: ThemeTokens;
  }>;
}
export function validateThemePluginManifest(
  raw: unknown,
): raw is ThemePluginManifest {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const value = raw as ThemePluginManifest;
    if (
      Object.keys(value).some(
        (key) =>
          ![
            'schemaVersion',
            'compatibility',
            'id',
            'type',
            'version',
            'themes',
            'presentation',
            'name',
            'description',
          ].includes(key),
      ) ||
      value.schemaVersion !== 1 ||
      (value.compatibility !== undefined &&
        !isPluginCompatibility(value.compatibility)) ||
      value.type !== 'theme' ||
      typeof value.id !== 'string' ||
      value.id.length > 80 ||
      !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(value.id) ||
      typeof value.version !== 'string' ||
      !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value.version) ||
      !Array.isArray(value.themes) ||
      value.themes.length < 1 ||
      value.themes.length > 12 ||
      (value.name !== undefined && !isPluginDisplayText(value.name, 120)) ||
      (value.description !== undefined &&
        !isPluginDisplayText(value.description, 1000, true)) ||
      (value.presentation !== undefined &&
        !isPluginPresentation(value.presentation))
    )
      return false;
    const keys = new Set<string>();
    for (const theme of value.themes) {
      if (
        !theme ||
        typeof theme !== 'object' ||
        Object.keys(theme).some(
          (key) => !['key', 'name', 'description', 'tokens'].includes(key),
        ) ||
        typeof theme.key !== 'string' ||
        theme.key.length > 60 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(theme.key) ||
        keys.has(theme.key) ||
        typeof theme.name !== 'string' ||
        !theme.name.trim() ||
        theme.name.length > 100 ||
        (theme.description !== undefined &&
          (typeof theme.description !== 'string' ||
            theme.description.length > 500))
      )
        return false;
      keys.add(theme.key);
      validateThemeTokens(theme.tokens);
    }
    return true;
  } catch {
    return false;
  }
}
