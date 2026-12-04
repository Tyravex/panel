import { BadRequestException } from '@nestjs/common';
import {
  isApplicationEnvironmentKey,
  type BotIdentitySelection,
} from '@shared/types';

export function botIdentitySelection(
  query: Record<string, unknown>,
): BotIdentitySelection {
  if (
    Object.keys(query).some(
      (key) => !['source', 'key', 'refresh'].includes(key),
    ) ||
    ![undefined, 'auto', 'panel', 'file'].includes(
      query.source as string | undefined,
    ) ||
    ![undefined, '0', '1'].includes(query.refresh as string | undefined) ||
    (query.key !== undefined &&
      (typeof query.key !== 'string' ||
        !isApplicationEnvironmentKey(query.key)))
  )
    throw new BadRequestException('BOT_IDENTITY_SELECTION_INVALID');
  return {
    source: (query.source ?? 'auto') as BotIdentitySelection['source'],
    ...(typeof query.key === 'string' ? { key: query.key } : {}),
  };
}
