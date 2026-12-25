import { BadRequestException } from '@nestjs/common';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { ACCOUNT_API_SCOPES, type AccountApiScope } from '@shared/types';

export const hashCredential = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export const isCredentialId = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
    value,
  );
export function equalHash(left: string, right: string) {
  return (
    /^[a-f0-9]{64}$/.test(left) &&
    /^[a-f0-9]{64}$/.test(right) &&
    timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'))
  );
}
export function record(input: unknown, allowed: readonly string[]) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !allowed.includes(key))
  )
    throw new BadRequestException('ACCOUNT_INPUT_INVALID');
  return input as Record<string, unknown>;
}
export function credentialLabel(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.trim().length < 1 ||
    value.trim().length > 64 ||
    // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
    /[\x00-\x1f\x7f]/.test(value)
  )
    throw new BadRequestException('ACCOUNT_INPUT_INVALID');
  return value.trim();
}
export function apiKeyInput(input: unknown, now = Date.now()) {
  const v = record(input, [
    'label',
    'scopes',
    'serviceIds',
    'expiresAt',
    'confirmationPassword',
    'code',
  ]);
  if (
    !Array.isArray(v.scopes) ||
    !v.scopes.length ||
    v.scopes.length > ACCOUNT_API_SCOPES.length ||
    v.scopes.some(
      (scope) => !(ACCOUNT_API_SCOPES as readonly unknown[]).includes(scope),
    ) ||
    new Set(v.scopes).size !== v.scopes.length
  )
    throw new BadRequestException('ACCOUNT_SCOPES_INVALID');
  if (
    !Array.isArray(v.serviceIds) ||
    !v.serviceIds.length ||
    v.serviceIds.length > 50 ||
    v.serviceIds.some(
      (id) => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id),
    ) ||
    new Set(v.serviceIds).size !== v.serviceIds.length
  )
    throw new BadRequestException('ACCOUNT_SERVICES_REQUIRED');
  const expiresAt =
    typeof v.expiresAt === 'string' ? new Date(v.expiresAt) : new Date(NaN);
  if (
    !Number.isFinite(expiresAt.getTime()) ||
    expiresAt.getTime() < now + 60000 ||
    expiresAt.getTime() > now + 365 * 86400000
  )
    throw new BadRequestException('ACCOUNT_EXPIRY_INVALID');
  return {
    ...v,
    label: credentialLabel(v.label),
    scopes: v.scopes as AccountApiScope[],
    serviceIds: v.serviceIds as string[],
    expiresAt,
  };
}
export function createApiCredential() {
  const id = randomUUID();
  const token = `tyx_${id}.${randomBytes(32).toString('base64url')}`;
  return {
    id,
    token,
    prefix: `tyx_${id.slice(0, 12)}`,
    secretHash: hashCredential(token),
  };
}
export function apiCredentialId(token: unknown) {
  return typeof token === 'string'
    ? /^tyx_([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\.[A-Za-z0-9_-]{43}$/.exec(
        token,
      )?.[1]
    : undefined;
}
