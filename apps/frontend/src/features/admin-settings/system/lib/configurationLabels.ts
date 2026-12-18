import type { TFunction } from "i18next";
import type {
  AlertRecipientDirectory,
  ConfigurationSection,
  AlertSettings,
} from "@shared/types";
import { SYSTEM_ALERT_EVENTS } from "@shared/types";
import { alertEventField } from "../../notifications/management/lib/alertRuleDefaults";

type Context = {
  t: TFunction;
  section?: ConfigurationSection;
  directory?: AlertRecipientDirectory;
  settings?: AlertSettings;
};

export function configurationPathLabel(path: string[], { t }: Context) {
  return path
    .map((part, index) => {
      if (path.length > 1 && part === "management") return "";
      if (
        part === "rules" &&
        SYSTEM_ALERT_EVENTS.some((event) => event === path[index + 1])
      )
        return "";
      if (SYSTEM_ALERT_EVENTS.some((event) => event === part))
        return t(
          `adminSettings.configuration.fields.${alertEventField[part as keyof typeof alertEventField]}`,
        );
      if (part === "management")
        return t("adminSettings.alertManagement.navigation");
      if (
        index &&
        ["groups", "silences", "escalation"].includes(path[index - 1])
      )
        return part;
      return t(`adminSettings.changePreview.fields.${part}`, {
        defaultValue: t(`adminSettings.configuration.fields.${part}`, {
          defaultValue: t(`adminSettings.alertManagement.${part}`, {
            defaultValue: part,
          }),
        }),
      });
    })
    .filter(Boolean)
    .join(" › ");
}

export function configurationValueLabel(
  value: unknown,
  path: string[],
  context: Context,
): string {
  const { t, directory, settings } = context;
  const field = path[path.length - 1];
  if (/password|secret|token|privatekey/i.test(field))
    return t("adminSettings.changePreview.hidden");
  if (value === undefined || value === null)
    return t(
      field === "management" || field === "defaultRecipients"
        ? "adminSettings.changePreview.inherited"
        : "adminSettings.overview.notSet",
    );
  if (typeof value === "boolean")
    return t(
      value
        ? "adminSettings.overview.enabled"
        : "adminSettings.overview.disabled",
    );
  if (typeof value === "number") {
    if (/Minutes$/.test(field))
      return t("adminSettings.alertManagement.minutes", { count: value });
    if (/Percent$/.test(field)) return `${value}%`;
    return String(value);
  }
  if (Array.isArray(value)) {
    if (!value.length) return t("adminSettings.changePreview.none");
    return value
      .map((item) => {
        if (field === "roleIds")
          return (
            directory?.roles.find((role) => role.id === item)?.name ??
            t("adminSettings.changePreview.unresolvedRole", {
              id: String(item),
            })
          );
        if (field === "userIds" || field === "excludedUserIds")
          return (
            directory?.users.find((user) => user.id === item)?.username ??
            t("adminSettings.changePreview.unresolvedUser", {
              id: String(item),
            })
          );
        if (field === "groupIds")
          return (
            settings?.management?.groups.find((group) => group.id === item)
              ?.name ??
            t("adminSettings.changePreview.unresolvedGroup", {
              id: String(item),
            })
          );
        if (field === "recipientPermissions" && typeof item === "string")
          return t(
            `adminSettings.alertRules.recipients.${item.split(":")[0]}`,
            { defaultValue: item },
          );
        return configurationValueLabel(item, [...path, "item"], context);
      })
      .join(", ");
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.name === "string") return record.name;
    if ("roleIds" in record || "userIds" in record) {
      const selected = Object.entries(record).filter(
        ([, items]) => Array.isArray(items) && items.length,
      );
      return selected.length
        ? selected
            .map(
              ([key, items]) =>
                `${configurationPathLabel([key], context)}: ${configurationValueLabel(items, [...path, key], context)}`,
            )
            .join("; ")
        : t("adminSettings.changePreview.none");
    }
    return t("adminSettings.changePreview.structured");
  }
  if (field === "severity")
    return t(`Navbar.Notifications.filter_${String(value)}`, {
      defaultValue: String(value),
    });
  if (
    ["recipientMode", "panel", "toast", "sound", "email", "discord"].includes(
      field,
    )
  )
    return t(`adminSettings.alertManagement.${String(value)}`, {
      defaultValue: String(value),
    });
  if (field === "mode")
    return t(`adminSettings.configuration.modes.${String(value)}`, {
      defaultValue: String(value),
    });
  return String(value) || t("adminSettings.changePreview.none");
}
