import { Moon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  ResolvedNotificationPreferences,
  NotificationQuietHours as QuietHours,
} from "@shared/types";
import { TimezoneSelect } from "@/shared/ui/timezone-select/TimezoneSelect";
export function NotificationQuietHours({
  value,
  disabled,
  onChange,
}: {
  value: ResolvedNotificationPreferences;
  disabled: boolean;
  onChange(value: ResolvedNotificationPreferences): void;
}) {
  const { t } = useTranslation(),
    tr = (key: string) =>
      t(`userSettings.notificationPreferences.experience.${key}`);
  const quiet = value.quietHours;
  const update = (patch: Partial<QuietHours>) =>
    onChange({ ...value, quietHours: { ...quiet, ...patch } });
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-xl border border-border-subtle p-3"
    >
      <legend className="flex items-center gap-2 px-1 text-sm font-medium">
        <Moon size={15} aria-hidden="true" />
        {tr("quiet.title")}
      </legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={quiet.enabled}
          onChange={(event) => update({ enabled: event.target.checked })}
          className="accent-primary"
        />
        {tr("quiet.enabled")}
      </label>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("quiet.help")}
      </p>
      {quiet.enabled && (
        <fieldset disabled={disabled} className="space-y-3 disabled:opacity-50">
          <div className="grid grid-cols-2 gap-3">
            {(["start", "end"] as const).map((key) => (
              <label key={key} className="min-w-0 space-y-1 text-xs">
                <span className="block">{tr(`quiet.${key}`)}</span>
                <input
                  type="time"
                  required
                  value={quiet[key]}
                  onChange={(event) => {
                    if (event.target.value)
                      update({ [key]: event.target.value });
                  }}
                  className="w-full min-w-0 rounded-lg border border-border-subtle bg-background px-3 py-2"
                />
              </label>
            ))}
          </div>
          <div
            role="group"
            aria-label={tr("quiet.days")}
            className="flex flex-wrap gap-1"
          >
            {[1, 2, 3, 4, 5, 6, 7].map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={quiet.days.includes(day)}
                aria-label={tr(`quiet.day${day}`)}
                disabled={
                  disabled ||
                  !quiet.enabled ||
                  (quiet.days.includes(day) && quiet.days.length === 1)
                }
                onClick={() =>
                  update({
                    days: quiet.days.includes(day)
                      ? quiet.days.filter((value) => value !== day)
                      : [...quiet.days, day].sort(),
                  })
                }
                className={`rounded-lg border px-2.5 py-1.5 text-xs disabled:cursor-not-allowed ${quiet.days.includes(day) ? "border-primary/40 bg-primary/10 text-primary" : "border-border-subtle text-text-secondary"}`}
              >
                {tr(`quiet.day${day}`)}
              </button>
            ))}
          </div>
          <TimezoneSelect
            value={quiet.timeZone}
            onChange={(timeZone) => {
              if (timeZone) update({ timeZone });
            }}
          />
        </fieldset>
      )}
      <p className="text-xs leading-5 text-text-secondary">
        {tr("quiet.overnight")}
      </p>
    </fieldset>
  );
}
