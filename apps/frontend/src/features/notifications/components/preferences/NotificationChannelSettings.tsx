import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_CHANNELS,
  type ResolvedNotificationPreferences,
} from "@shared/types";
export function NotificationChannelSettings({
  draft,
  disabled,
  onChange,
}: {
  draft: ResolvedNotificationPreferences;
  disabled: boolean;
  onChange: (value: ResolvedNotificationPreferences) => void;
  administrative?: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`userSettings.notificationPreferences.${key}`);
  const form = { update: onChange };
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="mb-2 text-sm font-medium">
        {tr("channelsTitle")}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {NOTIFICATION_CHANNELS.map((channel) => {
          const unavailable =
            channel === "email"
              ? !draft.capabilities.emailReady
              : channel === "discord"
                ? !draft.capabilities.discordReady
                : false;
          return (
            <label
              key={channel}
              className="flex items-start gap-2 rounded-xl border border-border-subtle p-3 text-sm"
            >
              <input
                type="checkbox"
                checked={draft.channels[channel]}
                disabled={disabled || (unavailable && !draft.channels[channel])}
                onChange={(event) =>
                  form.update({
                    ...draft,
                    channels: {
                      ...draft.channels,
                      [channel]: event.target.checked,
                    },
                  })
                }
                className="mt-0.5 accent-primary"
              />
              <span>
                <span className="block">{tr(`channels.${channel}`)}</span>
                {unavailable && (
                  <span className="block text-xs text-text-secondary">
                    {tr(
                      channel === "email"
                        ? "unavailable.email"
                        : "unavailable.discord",
                    )}
                  </span>
                )}
                {channel === "sound" && (
                  <span className="block text-xs text-text-secondary">
                    {tr("soundHelp")}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
