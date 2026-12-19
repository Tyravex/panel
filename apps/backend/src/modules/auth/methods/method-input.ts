import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
export type ActorRequest = Request & {
  user: { id: number; permissions: string[] };
};
export function fields(value: unknown, allowed: string[]) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  )
    throw new BadRequestException('LOGIN_METHOD_INPUT_INVALID');
  return value as Record<string, unknown>;
}
