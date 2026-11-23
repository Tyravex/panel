export function localDateTime(date: Date, timezone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
export function scheduleDateToUtc(local: string, timezone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local))
    throw new Error("INVALID_SCHEDULE_DATE");
  const naive = new Date(local + "Z").getTime();
  if (!Number.isFinite(naive)) throw new Error("INVALID_SCHEDULE_DATE");
  // Choose the first occurrence of an ambiguous local time; reject nonexistent DST minutes.
  for (let offset = -14 * 60; offset <= 14 * 60; offset++) {
    const date = new Date(naive + offset * 60000);
    if (localDateTime(date, timezone) === local) return date.toISOString();
  }
  throw new Error("INVALID_SCHEDULE_DATE");
}
