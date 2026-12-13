import { setupPreferences } from '../setup-preferences';
import { BadRequestException } from '@nestjs/common';
import type { SetupPreferences, SetupOnboardingItemInput } from '@shared/types';

export const MAX_ONBOARDING_RECEIPTS = 128;
export const ONBOARDING_LEASE_MS = 10 * 60_000;
export const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const id = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,119}$/.test(value);

export const defaultPreferences = (): SetupPreferences => setupPreferences();

export function onboardingPreferences(value: unknown): SetupPreferences {
  if (value === undefined)
    throw new BadRequestException('SETUP_ONBOARDING_INVALID_PREFERENCES');
  return setupPreferences(value);
}

export function onboardingItemInput(value: unknown): SetupOnboardingItemInput {
  if (
    !record(value) ||
    Object.keys(value).length !== 5 ||
    Object.keys(value).some(
      (key) => !['kind', 'id', 'version', 'sha256', 'requestId'].includes(key),
    ) ||
    !['plugin', 'egg'].includes(value.kind as string) ||
    !id(value.id) ||
    typeof value.version !== 'string' ||
    !/^\d{1,9}\.\d{1,9}\.\d{1,9}(?:-[a-zA-Z0-9.-]{1,60})?$/.test(
      value.version,
    ) ||
    typeof value.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.sha256) ||
    typeof value.requestId !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      value.requestId,
    )
  )
    throw new BadRequestException('SETUP_ONBOARDING_INVALID_ITEM');
  return {
    kind: value.kind as 'plugin' | 'egg',
    id: value.id,
    version: value.version,
    sha256: value.sha256,
    requestId: value.requestId.toLowerCase(),
  };
}
