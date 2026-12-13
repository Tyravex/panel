import { ServiceUnavailableException } from '@nestjs/common';
import type {
  SetupOnboardingState,
  SetupOnboardingItemOutcome,
} from '@shared/types';
import {
  defaultPreferences,
  MAX_ONBOARDING_RECEIPTS,
  onboardingPreferences,
  onboardingItemInput,
  record,
} from './onboarding.input';

export function onboardingState(raw: unknown): SetupOnboardingState {
  if (!record(raw) || (raw.revision !== undefined && raw.revision !== 1))
    throw new ServiceUnavailableException('SETUP_ONBOARDING_STATE_UNAVAILABLE');
  try {
    const preferences =
      raw.preferences === undefined
        ? defaultPreferences()
        : onboardingPreferences(raw.preferences);
    const items = raw.items === undefined ? [] : raw.items;
    if (
      !Array.isArray(items) ||
      items.length > MAX_ONBOARDING_RECEIPTS ||
      items.some((item) => {
        if (!record(item)) return true;
        onboardingItemInput({
          kind: item.kind,
          id: item.id,
          requestId: item.requestId,
          version: item.version,
          sha256: item.sha256,
        });
        return (
          !['RUNNING', 'SUCCEEDED', 'FAILED', 'UNKNOWN'].includes(
            item.status as string,
          ) ||
          typeof item.startedAt !== 'string' ||
          item.startedAt.length > 40 ||
          !Number.isFinite(Date.parse(item.startedAt)) ||
          typeof item.leaseExpiresAt !== 'string' ||
          item.leaseExpiresAt.length > 40 ||
          !Number.isFinite(Date.parse(item.leaseExpiresAt)) ||
          Date.parse(item.leaseExpiresAt) < Date.parse(item.startedAt) ||
          (item.finishedAt !== undefined &&
            (typeof item.finishedAt !== 'string' ||
              item.finishedAt.length > 40 ||
              !Number.isFinite(Date.parse(item.finishedAt)))) ||
          (item.errorCode !== undefined &&
            (typeof item.errorCode !== 'string' ||
              !/^[A-Z][A-Z0-9_]{0,99}$/.test(item.errorCode)))
        );
      }) ||
      new Set(items.map((item: SetupOnboardingItemOutcome) => item.requestId))
        .size !== items.length ||
      (raw.completed !== undefined && typeof raw.completed !== 'boolean')
    )
      throw new Error('Invalid onboarding state');
    return {
      preferences,
      items: structuredClone(items) as SetupOnboardingItemOutcome[],
      completed: raw.completed === true,
    };
  } catch {
    throw new ServiceUnavailableException('SETUP_ONBOARDING_STATE_UNAVAILABLE');
  }
}

/** A lost process or response never authorizes replay of a possibly committed action. */
export function effectiveOutcome(
  item: SetupOnboardingItemOutcome,
  now = Date.now(),
): SetupOnboardingItemOutcome {
  return item.status === 'RUNNING' && Date.parse(item.leaseExpiresAt) <= now
    ? {
        ...item,
        status: 'UNKNOWN',
        errorCode: 'SETUP_ONBOARDING_RESULT_UNKNOWN',
      }
    : item;
}
