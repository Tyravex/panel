import { BadRequestException } from '@nestjs/common';
export function softwareError(code: string): never {
  throw new BadRequestException(code);
}
export function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function exact(
  value: unknown,
  keys: string[],
): asserts value is Record<string, unknown> {
  if (!object(value) || Object.keys(value).some((k) => !keys.includes(k)))
    softwareError('SOFTWARE_INVALID_REQUEST');
}
export function version(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_.+-]{1,80}$/.test(value);
}
