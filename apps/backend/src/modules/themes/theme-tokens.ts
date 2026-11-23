import { BadRequestException } from '@nestjs/common';

export const CORE_THEME_ID = 'tyravex-default';
export const themeColors = [
  'background',
  'surface',
  'surfaceElevated',
  'border',
  'primary',
  'accent',
  'textPrimary',
  'textSecondary',
  'success',
  'warning',
  'danger',
] as const;
export type ThemeTokens = Record<(typeof themeColors)[number], string> & {
  radius: number;
};
export const baseThemeTokens: ThemeTokens = {
  background: '#0b0d14',
  surface: '#151a27',
  surfaceElevated: '#1b2233',
  border: '#293247',
  primary: '#7791ff',
  accent: '#a58bff',
  textPrimary: '#f4f6ff',
  textSecondary: '#9ca8bf',
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
  radius: 16,
};
export const builtinThemes = [
  {
    id: CORE_THEME_ID,
    key: 'tyravex',
    name: 'Tyravex',
    tokens: baseThemeTokens,
  },
  {
    id: 'tyravex-midnight',
    key: 'midnight',
    name: 'Midnight',
    tokens: {
      ...baseThemeTokens,
      background: '#070f1c',
      surface: '#0e1d30',
      surfaceElevated: '#15283e',
      border: '#29435f',
      primary: '#56b7ef',
      accent: '#8c9aff',
      radius: 18,
    },
  },
  {
    id: 'tyravex-graphite',
    key: 'graphite',
    name: 'Graphite',
    tokens: {
      ...baseThemeTokens,
      background: '#101214',
      surface: '#1a1d21',
      surfaceElevated: '#24282e',
      border: '#39414a',
      primary: '#a7b6d5',
      accent: '#c3a6ef',
      radius: 12,
    },
  },
];
export function validateThemeTokens(raw: unknown): ThemeTokens {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException('INVALID_THEME_TOKENS');
  const value = raw as Record<string, unknown>;
  if (
    Object.keys(value).length !== themeColors.length + 1 ||
    Object.keys(value).some(
      (key) => ![...themeColors, 'radius'].includes(key as never),
    ) ||
    themeColors.some(
      (key) =>
        typeof value[key] !== 'string' ||
        !/^#[a-f0-9]{6}$/i.test(value[key] as string),
    ) ||
    !Number.isInteger(value.radius) ||
    (value.radius as number) < 0 ||
    (value.radius as number) > 24
  )
    throw new BadRequestException('INVALID_THEME_TOKENS');
  return {
    ...Object.fromEntries(
      themeColors.map((key) => [key, (value[key] as string).toLowerCase()]),
    ),
    radius: value.radius,
  } as ThemeTokens;
}
