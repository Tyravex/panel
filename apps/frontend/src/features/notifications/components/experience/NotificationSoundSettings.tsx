import { Play, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_SOUND_TONES,
  type ResolvedNotificationPreferences,
} from "@shared/types";
import { playNotificationSound } from "../../lib/notificationSound";
export function NotificationSoundSettings({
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
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-xl border border-border-subtle p-3"
    >
      <legend className="flex items-center gap-2 px-1 text-sm font-medium">
        <Volume2 size={15} aria-hidden="true" />
        {tr("sound.title")}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="block">{tr("sound.tone")}</span>
          <select
            className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
            value={value.sound.tone}
            onChange={(event) =>
              onChange({
                ...value,
                sound: {
                  ...value.sound,
                  tone: event.target.value as typeof value.sound.tone,
                },
              })
            }
          >
            {NOTIFICATION_SOUND_TONES.map((tone) => (
              <option key={tone} value={tone}>
                {tr(`sound.${tone}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="flex justify-between">
            {tr("sound.volume")}
            <span>{value.sound.volume}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={value.sound.volume}
            onChange={(event) =>
              onChange({
                ...value,
                sound: { ...value.sound, volume: Number(event.target.value) },
              })
            }
            className="mt-3 w-full accent-primary"
          />
        </label>
      </div>
      <button
        type="button"
        disabled={disabled || value.sound.volume === 0}
        onClick={() => playNotificationSound(value.sound, true)}
        className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs text-primary disabled:opacity-40"
      >
        <Play size={13} aria-hidden="true" />
        {tr("sound.preview")}
      </button>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("sound.help")}
      </p>
    </fieldset>
  );
}
