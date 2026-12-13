import { BadRequestException } from '@nestjs/common';
import type { SetupPreferences } from '@shared/types';

export function setupPreferences(input?: unknown): SetupPreferences {
  const defaults: SetupPreferences = {
    plugins: [],
    eggs: [],
    smtp: false,
    mfa: false,
    officialAddons: false,
  };
  if (input === undefined) return defaults;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('SETUP_INVALID_PREFERENCES');
  const value = input as Record<string, unknown>;
  if (
    Object.keys(value).some(
      (key) =>
        !['plugins', 'eggs', 'smtp', 'mfa', 'officialAddons'].includes(key),
    ) ||
    typeof value.smtp !== 'boolean' ||
    typeof value.mfa !== 'boolean' ||
    (value.officialAddons !== undefined &&
      typeof value.officialAddons !== 'boolean')
  )
    throw new BadRequestException('SETUP_INVALID_PREFERENCES');
  for (const key of ['plugins', 'eggs']) {
    const ids = value[key];
    if (
      !Array.isArray(ids) ||
      ids.length > 64 ||
      ids.some(
        (id) =>
          typeof id !== 'string' ||
          !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/.test(id),
      ) ||
      new Set(ids).size !== ids.length
    )
      throw new BadRequestException('SETUP_INVALID_PREFERENCES');
  }
  return {
    plugins: [...(value.plugins as string[])],
    eggs: [...(value.eggs as string[])],
    smtp: value.smtp,
    mfa: value.mfa,
    officialAddons: value.officialAddons === true,
  };
}
