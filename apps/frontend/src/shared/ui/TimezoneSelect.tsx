import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

function zones() {
  const source = (
    Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  ).supportedValuesOf;
  try {
    if (source) return ["UTC", ...source("timeZone")];
  } catch {}
  return [
    "UTC",
    "Europe/Warsaw",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "Europe/Rome",
    "Europe/Madrid",
    "Europe/Prague",
    "Europe/Kyiv",
    "Europe/Istanbul",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Toronto",
    "America/Mexico_City",
    "America/Sao_Paulo",
    "Africa/Cairo",
    "Africa/Johannesburg",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Bangkok",
    "Asia/Shanghai",
    "Asia/Tokyo",
    "Asia/Singapore",
    "Australia/Sydney",
    "Pacific/Auckland",
  ];
}
export function TimezoneSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (zone: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const options = useMemo(
    () =>
      [...new Set([...zones(), ...(value ? [value] : [])])]
        .map((zone) => {
          let offset = "";
          try {
            offset =
              new Intl.DateTimeFormat(language, {
                timeZone: zone,
                timeZoneName: "longOffset",
              })
                .formatToParts(new Date())
                .find((part) => part.type === "timeZoneName")?.value ?? "";
          } catch {}
          return {
            zone,
            label: `${zone.replaceAll("_", " ")}${offset ? ` · ${offset}` : ""}`,
          };
        })
        .sort((a, b) => a.zone.localeCompare(b.zone)),
    [value, language],
  );
  const filtered = options.filter(
    (option) =>
      option.zone === value ||
      option.label
        .toLocaleLowerCase(language)
        .includes(search.toLocaleLowerCase(language)),
  );
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm">{t("services.schedules.timezone")}</legend>
      <input
        type="search"
        aria-label={t("services.schedules.searchTimezone")}
        placeholder={t("services.schedules.searchTimezone")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="w-full rounded-xl border border-border-subtle bg-surface p-3 text-sm"
      />
      <select
        required
        aria-label={t("services.schedules.timezone")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-border-subtle bg-surface p-3 text-sm"
      >
        <option value="">{t("services.schedules.chooseTimezone")}</option>
        {filtered.map((option) => (
          <option key={option.zone} value={option.zone}>
            {option.label}
          </option>
        ))}
      </select>
      <p className="text-xs text-text-secondary">
        {t("services.schedules.offsetNote")}
      </p>
    </fieldset>
  );
}
