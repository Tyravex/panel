import {
  localOccurrence,
  nextOccurrence,
  validateSchedule,
} from '../schedule-time';
describe('Service schedule time calculations', () => {
  const base = {
    name: 'Restart',
    action: 'RESTART',
    cadence: 'DAILY',
    timezone: 'Europe/Warsaw',
    time: '04:00',
    days: [],
    at: null,
    enabled: true,
    stopForBackup: false,
    resumeAfterBackup: false,
  };
  it('uses the selected timezone rather than the server timezone', () => {
    const input = validateSchedule(base, new Date('2026-11-18T00:00:00Z'));
    expect(
      nextOccurrence(input, new Date('2026-11-18T00:00:00Z'))?.toISOString(),
    ).toBe('2026-11-18T03:00:00.000Z');
  });
  it('skips nonexistent spring DST minutes and handles repeated autumn minutes', () => {
    const input = validateSchedule({ ...base, time: '02:30' });
    expect(
      nextOccurrence(input, new Date('2027-03-28T00:00:00Z'))?.toISOString(),
    ).toBe('2027-03-29T00:30:00.000Z');
    expect(
      localOccurrence(new Date('2027-10-31T00:30:00Z'), 'Europe/Warsaw'),
    ).toBe(localOccurrence(new Date('2027-10-31T01:30:00Z'), 'Europe/Warsaw'));
  });
  it('selects only the requested weekdays', () => {
    const input = validateSchedule({ ...base, cadence: 'WEEKLY', days: [1] });
    expect(
      nextOccurrence(input, new Date('2026-11-18T00:00:00Z'))?.toISOString(),
    ).toBe('2026-11-23T03:00:00.000Z');
  });
  it('rejects past or invalid one-shot dates, invalid zones and unsafe options', () => {
    expect(() =>
      validateSchedule({ ...base, cadence: 'ONCE', at: 'bad' }),
    ).toThrow();
    expect(() =>
      validateSchedule({ ...base, timezone: 'not/a-zone' }),
    ).toThrow();
    expect(() =>
      validateSchedule({ ...base, cadence: 'WEEKLY', days: [] }),
    ).toThrow();
    expect(() => validateSchedule({ ...base, stopForBackup: true })).toThrow();
  });
});
