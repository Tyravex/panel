import { BadRequestException } from '@nestjs/common';
import type { EggNetwork } from '@shared/types';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const fields = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));

export function validateEggNetwork(
  value: unknown,
  category?: string,
): asserts value is EggNetwork {
  const fail = () => {
    throw new BadRequestException('INVALID_EGG_NETWORK');
  };
  if (
    !object(value) ||
    !fields(value, [
      'mode',
      'ports',
      'dns',
      'portMapping',
      'primaryPortRange',
    ]) ||
    (value.portMapping !== undefined && value.portMapping !== 'identity') ||
    !['none', 'optional', 'required'].includes(String(value.mode)) ||
    !Array.isArray(value.ports) ||
    value.ports.length > 8 ||
    !object(value.dns) ||
    !fields(value.dns, ['mode', 'service']) ||
    !['none', 'address', 'srv'].includes(String(value.dns.mode))
  )
    return fail();
  if (value.primaryPortRange !== undefined) {
    const range = value.primaryPortRange;
    if (
      !object(range) ||
      !fields(range, ['minimum', 'maximum']) ||
      !Number.isSafeInteger(range.minimum) ||
      !Number.isSafeInteger(range.maximum) ||
      Number(range.minimum) < 1024 ||
      Number(range.maximum) > 65535 ||
      Number(range.minimum) > Number(range.maximum) ||
      value.portMapping !== 'identity'
    )
      return fail();
  }
  if (category === 'server' && value.mode !== 'required') return fail();
  if (
    value.mode === 'none'
      ? value.ports.length !== 0 || value.dns.mode !== 'none'
      : value.ports.length === 0
  )
    return fail();
  const names = new Set<string>(),
    slots = new Set<string>(),
    containers = new Set<string>();
  for (const [index, port] of (value.ports as unknown[]).entries()) {
    if (
      !object(port) ||
      !fields(port, [
        'name',
        'protocol',
        'containerPort',
        'hostOffset',
        'purpose',
      ]) ||
      typeof port.name !== 'string' ||
      !/^[a-z][a-z0-9-]{0,39}$/.test(port.name) ||
      !['tcp', 'udp'].includes(String(port.protocol)) ||
      !Number.isSafeInteger(port.containerPort) ||
      Number(port.containerPort) < 1 ||
      Number(port.containerPort) > 65535 ||
      !Number.isSafeInteger(port.hostOffset) ||
      Number(port.hostOffset) < -16 ||
      (Number(port.hostOffset) < 0 &&
        (value.portMapping !== 'identity' ||
          !object(value.primaryPortRange))) ||
      Number(port.hostOffset) > 65535 - 1024 ||
      // Wide game-specific offsets require an explicit identity range; never permit port overflow.
      (Number(port.hostOffset) > 16 &&
        (value.portMapping !== 'identity' ||
          !object(value.primaryPortRange))) ||
      (index === 0 && port.hostOffset !== 0) ||
      !['game', 'query', 'http', 'admin'].includes(String(port.purpose))
    )
      return fail();
    if (
      object(value.primaryPortRange) &&
      (Number(value.primaryPortRange.maximum) + Number(port.hostOffset) >
        65535 ||
        Number(value.primaryPortRange.minimum) + Number(port.hostOffset) < 1024)
    )
      return fail();
    const slot = `${String(port.protocol)}:${String(port.hostOffset)}`,
      container = `${String(port.protocol)}:${String(port.containerPort)}`;
    if (names.has(port.name) || slots.has(slot) || containers.has(container))
      return fail();
    names.add(port.name);
    slots.add(slot);
    containers.add(container);
  }
  if (
    value.dns.mode === 'srv'
      ? typeof value.dns.service !== 'string' ||
        !/^[a-z][a-z0-9-]{0,31}$/.test(value.dns.service) ||
        !value.ports.length
      : value.dns.service !== undefined
  )
    return fail();
}
