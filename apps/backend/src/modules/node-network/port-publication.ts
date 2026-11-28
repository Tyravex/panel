import type { ServicePortBinding } from '@shared/types';
import { createHash } from 'node:crypto';

/** Publication confirms Docker configuration, not external reachability or application health. */
export function inspectPublication(
  bindings: ServicePortBinding[],
  runtime?: Record<string, unknown>,
) {
  const ports: unknown = runtime?.publishedPorts;
  const verified =
    runtime?.portsVerified === true &&
    Array.isArray(ports) &&
    ports.length <= 64 &&
    ports.every((port: unknown) => {
      if (!port || typeof port !== 'object') return false;
      const row = port as Record<string, unknown>;
      return (
        ['tcp', 'udp'].includes(String(row.protocol)) &&
        Number.isSafeInteger(row.hostPort) &&
        Number(row.hostPort) >= 1024 &&
        Number(row.hostPort) <= 65535 &&
        Number.isSafeInteger(row.containerPort) &&
        Number(row.containerPort) >= 1 &&
        Number(row.containerPort) <= 65535
      );
    });
  return bindings.map((binding) => ({
    ...binding,
    publication: !verified
      ? ('UNKNOWN' as const)
      : (
            ports as {
              protocol: string;
              hostPort: number;
              containerPort: number;
              bindMatches?: boolean;
              bindFingerprint?: string;
            }[]
          ).some(
            (port) =>
              port.protocol === binding.protocol &&
              port.hostPort === binding.hostPort &&
              (!binding.hostIp ||
                (port.bindMatches === true &&
                  port.bindFingerprint ===
                    createHash('sha256')
                      .update(binding.hostIp)
                      .digest('hex'))) &&
              port.containerPort === binding.containerPort,
          )
        ? ('CONFIRMED' as const)
        : ('MISMATCH' as const),
  }));
}
