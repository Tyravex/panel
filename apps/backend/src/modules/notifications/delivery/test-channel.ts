import type { NotificationChannel } from '@shared/types';
/** Only host-created, persisted diagnostic records may bypass personal interruption defaults. */
export function notificationTestChannel(
  value: unknown,
): NotificationChannel | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  return record.isTest === true &&
    typeof record.testChannel === 'string' &&
    ['panel', 'toast', 'sound', 'email', 'discord'].includes(record.testChannel)
    ? (record.testChannel as NotificationChannel)
    : null;
}
