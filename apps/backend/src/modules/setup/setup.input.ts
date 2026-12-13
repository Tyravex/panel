import { BadRequestException } from '@nestjs/common';
import type { SetupInput } from '@shared/types';
import { validateRegistrationInput } from '../auth/registration-input.validator';
import { setupPreferences } from './setup-preferences';

export function setupInput(input: unknown): SetupInput {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('SETUP_INVALID_INPUT');
  const value = input as Record<string, unknown>;
  const allowed = [
    'owner',
    'panelName',
    'language',
    'timeZone',
    'registrationEnabled',
    'defaultRole',
    'preferences',
  ];
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw new BadRequestException('SETUP_INVALID_INPUT');
  const owner = validateRegistrationInput(value.owner);
  if (
    Buffer.byteLength(owner.password, 'utf8') > 72 ||
    owner.firstName ||
    owner.lastName
  )
    throw new BadRequestException('SETUP_INVALID_INPUT');
  if (
    typeof value.panelName !== 'string' ||
    value.panelName !== value.panelName.trim() ||
    !value.panelName.length ||
    value.panelName.length > 60 ||
    /[\p{C}<>]/u.test(value.panelName) ||
    !['en', 'pl'].includes(String(value.language)) ||
    typeof value.registrationEnabled !== 'boolean' ||
    value.defaultRole !== 'User' ||
    typeof value.timeZone !== 'string' ||
    value.timeZone.length > 100
  )
    throw new BadRequestException('SETUP_INVALID_INPUT');
  try {
    new Intl.DateTimeFormat('en', { timeZone: value.timeZone });
  } catch {
    throw new BadRequestException('SETUP_INVALID_INPUT');
  }
  return {
    owner,
    panelName: value.panelName,
    language: value.language as 'en' | 'pl',
    timeZone: value.timeZone,
    registrationEnabled: value.registrationEnabled,
    defaultRole: 'User',
    preferences: setupPreferences(value.preferences),
  };
}
