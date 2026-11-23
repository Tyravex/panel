import type { TFunction } from 'i18next';
import { getApiErrorMessage } from '@/shared/lib/getApiErrorMessage';

export function workspaceError(error: unknown, t: TFunction) {
  const message = getApiErrorMessage(error);
  return /^[A-Z_]{1,64}$/.test(message) ? t(`services.live.errors.${message}`, { defaultValue: message }) : message;
}
