import type { ServicePortBinding } from '@shared/types';
import { isIP } from 'node:net';

export function isOptionalHostIp(value: unknown): boolean {
  if (value === undefined) return true;
  if (
    typeof value !== 'string' ||
    value.includes('%') ||
    !isIP(value) ||
    value === '0.0.0.0'
  )
    return false;
  if (isIP(value) === 6) {
    const normalized = new URL(`http://[${value}]/`).hostname;
    return normalized !== '[::]' && !normalized.startsWith('[::ffff:');
  }
  return true;
}

export function isServicePortBindings(
  value: unknown,
): value is ServicePortBinding[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8)
    return false;
  const names = new Set<string>(),
    hosts = new Set<string>(),
    containers = new Set<string>();
  return (value as unknown[]).every((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const port = raw as Record<string, unknown>;
    if (
      Object.keys(port).some(
        (key) =>
          !['name', 'protocol', 'containerPort', 'hostPort', 'hostIp'].includes(
            key,
          ),
      ) ||
      typeof port.name !== 'string' ||
      !isOptionalHostIp(port.hostIp) ||
      !/^[a-z][a-z0-9-]{0,39}$/.test(port.name) ||
      !['tcp', 'udp'].includes(String(port.protocol)) ||
      !Number.isSafeInteger(port.hostPort) ||
      Number(port.hostPort) < 1024 ||
      Number(port.hostPort) > 65535 ||
      !Number.isSafeInteger(port.containerPort) ||
      Number(port.containerPort) < 1 ||
      Number(port.containerPort) > 65535
    )
      return false;
    const host = `${String(port.protocol)}:${String(port.hostPort)}`,
      container = `${String(port.protocol)}:${String(port.containerPort)}`;
    if (names.has(port.name) || hosts.has(host) || containers.has(container))
      return false;
    names.add(port.name);
    hosts.add(host);
    containers.add(container);
    return true;
  });
}
