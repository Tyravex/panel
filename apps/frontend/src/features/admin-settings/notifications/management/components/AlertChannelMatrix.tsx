import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SEVERITIES,
  type AlertChannelMatrix as Matrix,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
export function AlertChannelMatrix({
  value,
  onChange,
  disabled = false,
}: {
  value: Matrix;
  onChange: (value: Matrix) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle">
      <table className="w-full text-xs text-left">
        <thead>
          <tr>
            <th className="p-2">{tr("severity")}</th>
            {NOTIFICATION_CHANNELS.map((channel) => (
              <th key={channel} className="p-2">
                {t(`userSettings.notificationPreferences.channels.${channel}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {NOTIFICATION_SEVERITIES.map((severity) => (
            <tr key={severity}>
              <th className="p-2 font-normal">
                {t(`Navbar.Notifications.filter_${severity}`)}
              </th>
              {NOTIFICATION_CHANNELS.map((channel) => (
                <td className="p-2" key={channel}>
                  {channel === "panel" ? (
                    <span className="text-text-secondary">
                      {tr("retained")}
                    </span>
                  ) : (
                    <select
                      aria-label={`${severity} ${channel}`}
                      disabled={disabled}
                      className={formStyles.input}
                      value={value[severity]?.[channel] ?? "inherit"}
                      onChange={(event) =>
                        onChange({
                          ...value,
                          [severity]: {
                            ...value[severity],
                            [channel]: event.target.value as
                              "inherit" | "on" | "off",
                          },
                        })
                      }
                    >
                      {(["inherit", "on", "off"] as const).map((mode) => (
                        <option key={mode} value={mode}>
                          {tr(mode)}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border-subtle p-3 text-text-secondary">
        {tr("channelConsentHelp")}
      </p>
    </div>
  );
}
