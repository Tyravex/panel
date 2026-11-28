import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isIP } from 'node:net';
export { networkBindingsConflict as bindsConflict } from '@shared/types';
import {
  object,
  publicIp as validatePublicIp,
} from '@/modules/domains/policy/domain-validation';
import {
  addressScope,
  connectionHost,
  networkLabel,
} from '../network-validation';

export const WILDCARD_BIND = '0.0.0.0';
export function normalizeBindIp(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    value === WILDCARD_BIND
  )
    return WILDCARD_BIND;
  if (
    typeof value !== 'string' ||
    !isIP(value.trim()) ||
    value.trim() === '::' ||
    value.includes('%')
  )
    throw new BadRequestException('NETWORK_INVALID_BIND_IP');
  const ip = value.trim();
  // URL serialization canonicalizes IPv6, including alternate spellings of one interface.
  const normalized =
    isIP(ip) === 6 ? new URL(`http://[${ip}]/`).hostname.slice(1, -1) : ip;
  if (normalized === '::' || normalized.startsWith('::ffff:'))
    throw new BadRequestException('NETWORK_INVALID_BIND_IP');
  return normalized;
}
export function bindingConflictWhere(bindIp: string) {
  return bindIp === WILDCARD_BIND
    ? {}
    : { bindIp: { in: [bindIp, WILDCARD_BIND, '::'] } };
}
export function addressInput(input: unknown) {
  const value = object(input, [
    'name',
    'host',
    'alias',
    'bindIp',
    'ipv4',
    'ipv6',
    'isEnabled',
    'isDefault',
  ]);
  const candidate = connectionHost(value.host);
  const host =
    candidate && isIP(candidate) === 6 ? normalizeBindIp(candidate) : candidate;
  const name = networkLabel(value.name);
  if (
    !host ||
    host === WILDCARD_BIND ||
    !name ||
    typeof value.isEnabled !== 'boolean' ||
    typeof value.isDefault !== 'boolean' ||
    (value.isDefault && !value.isEnabled)
  )
    throw new BadRequestException('NETWORK_INVALID_ADDRESS');
  const alias =
    value.alias == null || value.alias === ''
      ? null
      : connectionHost(value.alias);
  if (alias && (isIP(alias) || addressScope(alias) !== 'PUBLIC'))
    throw new BadRequestException('NETWORK_INVALID_ADDRESS_ALIAS');
  function publicIp(raw: unknown, family: 4 | 6) {
    if (raw === '' || raw == null) return null;
    const ip = connectionHost(raw);
    try {
      if (!ip) throw new Error('Empty address');
      return validatePublicIp(ip, family);
    } catch {
      throw new BadRequestException('NETWORK_INVALID_PUBLIC_IP');
    }
  }
  return {
    name,
    host,
    alias,
    bindIp: normalizeBindIp(value.bindIp),
    ipv4: publicIp(value.ipv4, 4),
    ipv6: publicIp(value.ipv6, 6),
    isEnabled: value.isEnabled,
    isDefault: value.isDefault,
  };
}

/** Caller holds the node row lock; disabled addresses only retain existing allocations. */
export async function selectNodeAddress(
  tx: Prisma.TransactionClient,
  nodeId: string,
  addressId?: string,
  retainedId?: string | null,
) {
  const id = addressId ?? retainedId;
  const address = await tx.nodeAddress.findFirst({
    where: id ? { id, nodeId } : { nodeId, isDefault: true, isEnabled: true },
  });
  if (id && (!address || (!address.isEnabled && id !== retainedId)))
    throw new ConflictException('NETWORK_ADDRESS_UNAVAILABLE');
  // Nodes without a legacy endpoint remain configurable before an address is supplied.
  if (!address && !id && (await tx.nodeAddress.count({ where: { nodeId } })))
    throw new ConflictException('NETWORK_ADDRESS_REQUIRED');
  return address;
}
