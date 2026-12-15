import type { PanelUpdateSettings } from "@shared/types";
export function scheduleSegments(
  settings: PanelUpdateSettings,
  day: number,
): { start: number; width: number }[] {
  const minutes = (value: string) =>
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
      : null;
  const start = minutes(settings.windowStart),
    end = minutes(settings.windowEnd);
  if (start === null || end === null || start === end) return [];
  if (start < end)
    return settings.updateDays.includes(day)
      ? [{ start: start / 14.4, width: (end - start) / 14.4 }]
      : [];
  // Early hours belong to the previous day's installation window.
  return [
    ...(settings.updateDays.includes((day + 6) % 7) && end
      ? [{ start: 0, width: end / 14.4 }]
      : []),
    ...(settings.updateDays.includes(day)
      ? [{ start: start / 14.4, width: (1440 - start) / 14.4 }]
      : []),
  ];
}
