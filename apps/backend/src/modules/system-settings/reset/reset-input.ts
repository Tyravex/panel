import { BadRequestException } from '@nestjs/common';
import { PANEL_RESET_GROUPS, type PanelResetSelection } from '@shared/types';

export function resetSelection(body: unknown): PanelResetSelection {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('RESET_INVALID_SELECTION');
  const raw = body as Record<string, unknown>;
  if (
    Object.keys(raw).some((key) => !['mode', 'keep'].includes(key)) ||
    !['selective', 'full'].includes(String(raw.mode)) ||
    !Array.isArray(raw.keep) ||
    raw.keep.length > PANEL_RESET_GROUPS.length ||
    raw.keep.some(
      (key: unknown) => !PANEL_RESET_GROUPS.some((group) => group === key),
    )
  )
    throw new BadRequestException('RESET_INVALID_SELECTION');
  if (raw.mode === 'full' && raw.keep.length)
    throw new BadRequestException('RESET_INVALID_SELECTION');
  return {
    mode: raw.mode as PanelResetSelection['mode'],
    keep: PANEL_RESET_GROUPS.filter((group) =>
      (raw.keep as unknown[]).includes(group),
    ),
  };
}
