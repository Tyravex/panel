import { BadRequestException } from '@nestjs/common';
import type { ServiceRestartPolicy } from '@shared/types';

export const defaultRestartPolicy = (
  serviceId: string,
): ServiceRestartPolicy => ({
  serviceId,
  enabled: false,
  desiredState: 'STOPPED',
  maxAttempts: 3,
  initialDelaySeconds: 10,
  maxDelaySeconds: 300,
  resetAfterSeconds: 600,
  version: 0,
});

export function restartPolicyInput(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('SERVICE_RESTART_POLICY_INVALID');
  const v = input as Record<string, unknown>;
  const keys = [
    'enabled',
    'maxAttempts',
    'initialDelaySeconds',
    'maxDelaySeconds',
    'resetAfterSeconds',
    'expectedVersion',
  ];
  if (
    Object.keys(v).length !== keys.length ||
    Object.keys(v).some((k) => !keys.includes(k)) ||
    typeof v.enabled !== 'boolean'
  )
    throw new BadRequestException('SERVICE_RESTART_POLICY_INVALID');
  for (const [key, min, max] of [
    ['maxAttempts', 1, 10],
    ['initialDelaySeconds', 5, 300],
    ['maxDelaySeconds', 5, 3600],
    ['resetAfterSeconds', 60, 86400],
    ['expectedVersion', 0, 2147483646],
  ] as const) {
    if (
      !Number.isInteger(v[key]) ||
      (v[key] as number) < min ||
      (v[key] as number) > max
    )
      throw new BadRequestException('SERVICE_RESTART_POLICY_INVALID');
  }
  if ((v.maxDelaySeconds as number) < (v.initialDelaySeconds as number))
    throw new BadRequestException('SERVICE_RESTART_POLICY_INVALID');
  return v as unknown as Omit<
    ServiceRestartPolicy,
    'serviceId' | 'desiredState' | 'version'
  > & { expectedVersion: number };
}
