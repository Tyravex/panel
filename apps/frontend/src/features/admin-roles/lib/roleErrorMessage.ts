import i18n from 'i18next';
import { getApiErrorMessage } from '@/shared/lib/getApiErrorMessage';

export function roleErrorMessage(error: unknown) {
  const message = getApiErrorMessage(error);
  return /^PLUGIN_ROLE_(DELETE|NAME)_PROTECTED$/.test(message)
    ? i18n.t(message, { ns: 'plugin.tyravex.support-center' }) : message;
}
