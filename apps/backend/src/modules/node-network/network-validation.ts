import { BadRequestException } from '@nestjs/common';
import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import { isPublicRegistryIp } from '@/infrastructure/http/public-url';
import { object } from '../domains/policy/domain-validation';

export function connectionHost(input: unknown): string | null {
  if (input === null || input === '') return null;
  if (typeof input !== 'string' || input.length > 253)
    throw new BadRequestException('NETWORK_INVALID_HOST');
  const trimmed = input.trim();
  const value =
    trimmed.startsWith('[') && trimmed.endsWith(']')
      ? trimmed.slice(1, -1)
      : trimmed;
  if (isIP(value)) return value.toLowerCase();
  if (/[\s/\\?#:@]/.test(value))
    throw new BadRequestException('NETWORK_INVALID_HOST');
  const name = domainToASCII(value.toLowerCase().replace(/\.$/, ''));
  if (
    !name ||
    name.length > 253 ||
    name
      .split('.')
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
    throw new BadRequestException('NETWORK_INVALID_HOST');
  return name;
}
export function addressScope(host: string): 'LOCAL' | 'LAN' | 'PUBLIC' {
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    /^127\./.test(host)
  )
    return 'LOCAL';
  if (isIP(host) === 4) return isPublicRegistryIp(host) ? 'PUBLIC' : 'LAN';
  if (isIP(host) === 6)
    return /^[23][0-9a-f]{0,3}:/i.test(host) ? 'PUBLIC' : 'LAN';
  return !host.includes('.') || /\.(?:local|internal|lan|home|test)$/.test(host)
    ? 'LAN'
    : 'PUBLIC';
}
export function connectionAddress(host: string, port: number) {
  return `${isIP(host) === 6 ? `[${host}]` : host}:${port}`;
}
export function port(input: unknown): number {
  if (
    !Number.isInteger(input) ||
    (input as number) < 1024 ||
    (input as number) > 65535
  )
    throw new BadRequestException('NETWORK_INVALID_PORT');
  return input as number;
}
export function protocol(input: unknown): 'tcp' | 'udp' {
  if (input !== 'tcp' && input !== 'udp')
    throw new BadRequestException('NETWORK_INVALID_PROTOCOL');
  return input;
}
export function poolInput(input: unknown) {
  const value = object(input, [
    'startPort',
    'endPort',
    'protocol',
    'label',
    'isEnabled',
    'addressId',
  ]);
  const startPort = port(value.startPort),
    endPort = port(value.endPort);
  if (
    endPort < startPort ||
    endPort - startPort >= 1000 ||
    typeof value.isEnabled !== 'boolean'
  )
    throw new BadRequestException('NETWORK_INVALID_RANGE');
  return {
    ...(value.addressId !== undefined
      ? { addressId: networkAddressId(value.addressId) }
      : {}),
    startPort,
    endPort,
    protocol: protocol(value.protocol),
    label: networkLabel(value.label),
    isEnabled: value.isEnabled,
  };
}
export function networkLabel(input: unknown) {
  if (
    typeof input !== 'string' ||
    input.length > 80 ||
    Array.from(input).some((character) => character.charCodeAt(0) < 32)
  )
    throw new BadRequestException('NETWORK_INVALID_LABEL');
  return input.trim();
}

export function networkAddressId(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 100)
    throw new BadRequestException('NETWORK_INVALID_ADDRESS');
  return value;
}
