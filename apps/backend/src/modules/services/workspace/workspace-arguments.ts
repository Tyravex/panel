import { ForbiddenException } from '@nestjs/common';

export function decodeWorkspaceArguments(
  payload: string,
): Record<string, unknown> {
  const value: unknown = JSON.parse(payload);
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ForbiddenException('Invalid workspace arguments');
  return value as Record<string, unknown>;
}
