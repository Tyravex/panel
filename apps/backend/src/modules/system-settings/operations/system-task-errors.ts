/** Only these operational codes may leave the worker; raw provider errors can contain credentials. */
export const SYSTEM_TASK_ERROR_CODES = new Set([
  'SYSTEM_TASK_INTERRUPTED',
  'BACKUP_KEY_REQUIRED',
  'BACKUP_CONFIGURATION_REQUIRED',
  'BACKUP_SIZE_LIMIT',
  'BACKUP_STORAGE_LIMIT',
  'BACKUP_TIMEOUT',
  'BACKUP_CHECKSUM_FAILED',
  'POSTGRES_DUMP_FAILED',
  'POSTGRES_TOOL_UNAVAILABLE',
  'SMTP_DELIVERY_FAILED',
  'SMTP_CONFIGURATION_REQUIRED',
  'SECURITY_KEY_REQUIRED',
  'BACKUP_NOT_FOUND',
  'SYSTEM_TASK_FAILED',
  'SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE',
  'INVALID_SYSTEM_ALERT_TEST',
]);
export function safeSystemTaskError(value: unknown): string {
  return typeof value === 'string' && SYSTEM_TASK_ERROR_CODES.has(value)
    ? value
    : 'SYSTEM_TASK_FAILED';
}
