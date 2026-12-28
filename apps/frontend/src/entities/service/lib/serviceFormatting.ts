export function serviceDate(value: string, language = "en", timeOnly = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value || "—";
  const options: Intl.DateTimeFormatOptions = timeOnly
    ? { hour: "2-digit", minute: "2-digit", second: "2-digit" }
    : { dateStyle: "short", timeStyle: "medium" };
  try {
    return new Intl.DateTimeFormat(language, options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", options).format(date);
  }
}
export function serviceNumber(value: number, language = "en", digits = 0) {
  const options = {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  };
  try {
    return new Intl.NumberFormat(language, options).format(value);
  } catch {
    return new Intl.NumberFormat("en", options).format(value);
  }
}
export function serviceBytes(value: number, language = "en") {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value === 0) return "0 MiB";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const index = Math.max(
    0,
    Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024))),
  );
  const scaled = value / 1024 ** index;
  return `${serviceNumber(scaled, language, index === 0 || scaled >= 100 || Number.isInteger(scaled) ? 0 : 1)} ${units[index]}`;
}
