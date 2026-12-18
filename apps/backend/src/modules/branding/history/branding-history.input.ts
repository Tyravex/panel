import { BadRequestException } from '@nestjs/common';
import { PANEL_BRANDING_HISTORY_PAGE_LIMIT } from '@shared/types';
import { brandingInput } from '../branding.input';

export function brandingHistoryId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-z0-9]{20,40}$/.test(value))
    throw new BadRequestException('INVALID_BRANDING_HISTORY');
  return value;
}

export function brandingHistoryQuery(value: Record<string, unknown>) {
  if (Object.keys(value).some((key) => !['cursor', 'limit'].includes(key)))
    throw new BadRequestException('INVALID_BRANDING_HISTORY');
  const { cursor, limit } = value;
  if (
    limit !== undefined &&
    (typeof limit !== 'string' ||
      !/^[1-9]\d?$/.test(limit) ||
      Number(limit) > PANEL_BRANDING_HISTORY_PAGE_LIMIT)
  )
    throw new BadRequestException('INVALID_BRANDING_HISTORY');
  return {
    cursor: cursor === undefined ? undefined : brandingHistoryId(cursor),
    limit:
      limit === undefined ? PANEL_BRANDING_HISTORY_PAGE_LIMIT : Number(limit),
  };
}

export function brandingRestoreToken(value: unknown): string | null {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(value, 'expectedUpdatedAt')
  )
    throw new BadRequestException('INVALID_BRANDING_HISTORY');
  // Reuse the exact timestamp contract accepted by a normal branding save.
  return brandingInput({
    panelName: 'Tyravex',
    logoHash: null,
    iconHash: null,
    expectedUpdatedAt: (value as Record<string, unknown>).expectedUpdatedAt,
  }).expectedUpdatedAt;
}
