import { BadRequestException } from '@nestjs/common';
import type { ScheduleDraft } from '@shared/types';

export type ScheduleInput = Omit<ScheduleDraft, 'at'> & {
  at: Date | null;
};
function formatter(zone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}
export function localOccurrence(date: Date, timezone: string) {
  const parts = Object.fromEntries(
    formatter(timezone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
export function nextOccurrence(
  input: Pick<ScheduleInput, 'cadence' | 'timezone' | 'at' | 'time' | 'days'>,
  after: Date,
): Date | null {
  if (input.cadence === 'ONCE')
    return input.at && input.at > after ? input.at : null;
  const format = formatter(input.timezone);
  const start = Math.floor(after.getTime() / 60000) * 60000 + 60000;
  for (let tick = start; tick < start + 15 * 86400000; tick += 60000) {
    const date = new Date(tick);
    const p = Object.fromEntries(
      format.formatToParts(date).map((part) => [part.type, part.value]),
    );
    if (`${p.hour}:${p.minute}` !== input.time) continue;
    const weekday = new Date(
      `${p.year}-${p.month}-${p.day}T12:00:00Z`,
    ).getUTCDay();
    if (input.cadence === 'DAILY' || input.days.includes(weekday)) return date;
  }
  return null;
}
export function validateSchedule(
  raw: Record<string, unknown>,
  now = new Date(),
): ScheduleInput {
  if (
    typeof raw.name !== 'string' ||
    !raw.name.trim() ||
    raw.name.trim().length > 100 ||
    // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
    /[\x00-\x1f]/.test(raw.name)
  )
    throw new BadRequestException('INVALID_SCHEDULE_NAME');
  if (
    !['RESTART', 'STOP', 'BACKUP', 'RUST_WIPE_MAP', 'RUST_WIPE_ALL'].includes(
      String(raw.action),
    ) ||
    !['ONCE', 'DAILY', 'WEEKLY'].includes(String(raw.cadence))
  )
    throw new BadRequestException('INVALID_SCHEDULE_ACTION');
  if (typeof raw.timezone !== 'string' || raw.timezone.length > 100)
    throw new BadRequestException('INVALID_TIMEZONE');
  try {
    formatter(raw.timezone);
  } catch {
    throw new BadRequestException('INVALID_TIMEZONE');
  }
  for (const key of ['enabled', 'stopForBackup', 'resumeAfterBackup'])
    if (typeof raw[key] !== 'boolean')
      throw new BadRequestException('INVALID_SCHEDULE_OPTIONS');
  const input = {
    name: raw.name.trim(),
    action: raw.action,
    cadence: raw.cadence,
    timezone: raw.timezone,
    enabled: raw.enabled,
    stopForBackup: raw.stopForBackup,
    resumeAfterBackup: raw.resumeAfterBackup,
    at: null,
    time: null,
    days: [],
  } as ScheduleInput;
  if (input.action.startsWith('RUST_WIPE_') && !input.stopForBackup)
    throw new BadRequestException('INVALID_SCHEDULE_OPTIONS');
  if (
    (input.action !== 'BACKUP' &&
      !input.action.startsWith('RUST_WIPE_') &&
      (input.stopForBackup || input.resumeAfterBackup)) ||
    (input.resumeAfterBackup && !input.stopForBackup)
  )
    throw new BadRequestException('INVALID_SCHEDULE_OPTIONS');
  if (input.cadence === 'ONCE') {
    if (
      typeof raw.at !== 'string' ||
      !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(raw.at)
    )
      throw new BadRequestException('INVALID_SCHEDULE_DATE');
    input.at = new Date(raw.at);
    if (
      !Number.isFinite(input.at.getTime()) ||
      input.at <= now ||
      input.at.getTime() > now.getTime() + 366 * 86400000
    )
      throw new BadRequestException('INVALID_SCHEDULE_DATE');
  } else {
    if (
      typeof raw.time !== 'string' ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.time)
    )
      throw new BadRequestException('INVALID_SCHEDULE_TIME');
    input.time = raw.time;
    if (input.cadence === 'WEEKLY') {
      if (
        !Array.isArray(raw.days) ||
        !raw.days.length ||
        raw.days.length > 7 ||
        raw.days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
      )
        throw new BadRequestException('INVALID_SCHEDULE_DAYS');
      input.days = [
        ...new Set(
          (raw.days as unknown[]).filter(
            (day): day is number => typeof day === 'number',
          ),
        ),
      ].sort();
    }
  }
  return input;
}
