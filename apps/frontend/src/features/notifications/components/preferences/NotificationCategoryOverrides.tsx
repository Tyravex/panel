import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SEVERITIES,
  type NotificationCategory,
  type ResolvedNotificationPreferences,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
export function NotificationCategoryOverrides({
  category,
  value,
  disabled,
  onChange,
}: {
  category: NotificationCategory;
  value: ResolvedNotificationPreferences;
  disabled: boolean;
  onChange: (value: ResolvedNotificationPreferences) => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string) =>
    t(`userSettings.notificationPreferences.management.${key}`);
  const override = value.categoryOverrides[category] ?? {};
  const channelOptions = NOTIFICATION_CHANNELS.map((key) => ({
    key,
    label: t(`userSettings.notificationPreferences.channels.${key}`),
  }));
  const severityOptions = NOTIFICATION_SEVERITIES.map((key) => ({
    key,
    label: t(`Navbar.Notifications.filter_${key}`),
  }));
  function update(
    field: "channels" | "severities",
    key: string,
    setting: string,
  ) {
    const map = { ...override[field] } as Record<string, boolean>;
    if (setting === "") delete map[key];
    else map[key] = setting === "true";
    onChange({
      ...value,
      categoryOverrides: {
        ...value.categoryOverrides,
        [category]: { ...override, [field]: map },
      },
    });
  }
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-primary">
        {tr("categoryOptions")}
      </summary>
      <p className="my-2 text-text-secondary">{tr("categoryOverrideHelp")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["channels", "severities"] as const).map((field) => (
          <fieldset key={field} disabled={disabled} className="space-y-2">
            <legend className="font-medium">{tr(field)}</legend>
            {(field === "channels" ? channelOptions : severityOptions).map(
              ({ key, label }) => {
                const current = (
                  override[field] as Record<string, boolean> | undefined
                )?.[key];
                return (
                  <label
                    className="flex items-center justify-between gap-2"
                    key={key}
                  >
                    <span>{label}</span>
                    <select
                      aria-label={`${t(`userSettings.notificationPreferences.categories.${category}`)} — ${label}`}
                      className={`${formStyles.input} max-w-36`}
                      value={current === undefined ? "" : String(current)}
                      onChange={(event) =>
                        update(field, key, event.target.value)
                      }
                    >
                      <option value="">{tr("inherit")}</option>
                      <option value="true">{tr("on")}</option>
                      <option value="false">{tr("off")}</option>
                    </select>
                  </label>
                );
              },
            )}
          </fieldset>
        ))}
      </div>
      <button
        type="button"
        className={`${formStyles.secondary} mt-2`}
        disabled={disabled}
        onClick={() =>
          onChange({
            ...value,
            categoryOverrides: { ...value.categoryOverrides, [category]: {} },
          })
        }
      >
        {tr("inheritCategory")}
      </button>
    </details>
  );
}
