import { Layers, Moon, ShieldAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ResolvedNotificationPreferences } from "@shared/types";
import {
  applyNotificationPreset,
  notificationPresetName,
} from "../../lib/notificationPresets";
export function NotificationPresets({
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
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-sm font-semibold">{tr("presets.title")}</legend>
      <p className="text-xs text-text-secondary">
        {tr(`presets.${notificationPresetName(value)}`)}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {(
          [
            ["all", Layers],
            ["important", ShieldAlert],
            ["quiet", Moon],
          ] as const
        ).map(([id, Icon]) => (
          <button
            key={id}
            type="button"
            disabled={disabled}
            className="flex items-center justify-center gap-2 rounded-xl border border-border-subtle bg-background/30 px-3 py-2 text-xs hover:border-primary/50 disabled:opacity-40"
            onClick={() => onChange(applyNotificationPreset(value, id))}
          >
            <Icon size={15} aria-hidden="true" />
            {tr(`presets.${id}`)}
          </button>
        ))}
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("presets.help")}
      </p>
    </fieldset>
  );
}
