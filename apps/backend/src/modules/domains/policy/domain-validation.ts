import { BadRequestException } from '@nestjs/common';
import { domainToASCII } from 'node:url';
import { isIP } from 'node:net';
import { isPublicRegistryIp } from '@/infrastructure/http/public-url';

export function object(
  input: unknown,
  keys: string[],
): Record<string, unknown> {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !keys.includes(key))
  )
    throw new BadRequestException('DOMAIN_INVALID_INPUT');
  return input as Record<string, unknown>;
}
export function hostname(input: unknown): string {
  if (
    typeof input !== 'string' ||
    input.length > 253 ||
    input !== input.trim() ||
    /[\s/\\?#:@]/.test(input)
  )
    throw new BadRequestException('DOMAIN_INVALID_HOSTNAME');
  const name = domainToASCII(input.toLowerCase().replace(/\.$/, ''));
  if (
    !name ||
    name.length > 253 ||
    isIP(name) ||
    !name.includes('.') ||
    name
      .split('.')
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    /\.(?:localhost|local|internal|test|invalid|example)$/.test(name)
  )
    throw new BadRequestException('DOMAIN_INVALID_HOSTNAME');
  return name;
}
export function prefix(input: unknown, reserved: string[] = []): string {
  if (
    typeof input !== 'string' ||
    !/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(input) ||
    reserved.includes(input)
  )
    throw new BadRequestException('DOMAIN_INVALID_PREFIX');
  return input;
}
export function alias(input: unknown): string {
  if (input === undefined) return '';
  if (
    typeof input !== 'string' ||
    input.length > 80 ||
    // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
    /[\u0000-\u001f\u007f]/.test(input)
  )
    throw new BadRequestException('DOMAIN_INVALID_ALIAS');
  return input.trim();
}
export function integer(input: unknown, max: number): number {
  if (
    !Number.isInteger(input) ||
    (input as number) < 0 ||
    (input as number) > max
  )
    throw new BadRequestException('DOMAIN_INVALID_LIMIT');
  return input as number;
}
export function bool(input: unknown): boolean {
  if (typeof input !== 'boolean')
    throw new BadRequestException('DOMAIN_INVALID_INPUT');
  return input;
}
export function publicIp(input: unknown, family: 4 | 6): string | null {
  if (input === null || input === '') return null;
  if (
    typeof input !== 'string' ||
    isIP(input) !== family ||
    (family === 4
      ? !isPublicRegistryIp(input)
      : !/^[23][0-9a-f]{0,3}:/i.test(input) ||
        /^2001:(?:db8|0|10|20):/i.test(input))
  )
    throw new BadRequestException('DOMAIN_PUBLIC_IP_REQUIRED');
  return family === 6
    ? new URL(`http://[${input}]/`).hostname.slice(1, -1)
    : input;
}
