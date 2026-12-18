import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  emptyAlertRecipients,
  type AlertRecipientSelector,
  type AlertManagementConfiguration,
  type AlertRecipientDirectory,
  type AlertRecipientGroup,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { AlertRecipientEditor } from "./AlertRecipientEditor";
const groupRecipients = ({
  roleIds,
  userIds,
  permissions,
  excludedUserIds,
}: AlertRecipientSelector) => ({
  roleIds,
  userIds,
  permissions,
  excludedUserIds,
});
export function AlertRecipientGroups({
  value,
  directory,
  disabled,
  onChange,
}: {
  value: AlertManagementConfiguration;
  directory: AlertRecipientDirectory | undefined;
  disabled: boolean;
  onChange: (value: AlertManagementConfiguration) => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const update = (group: AlertRecipientGroup) =>
    onChange({
      ...value,
      groups: value.groups.map((item) => (item.id === group.id ? group : item)),
    });
  const references = (id: string) =>
    [
      value.defaultRecipients,
      ...value.rules.flatMap((rule) => [
        rule.recipients,
        rule.mandatoryRecipients,
        ...rule.escalation.map((step) => step.recipients),
      ]),
    ].filter((selector) => selector?.groupIds.includes(id)).length;
  return (
    <section className="space-y-3">
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{tr("groups")}</h3>
        <button
          type="button"
          className={formStyles.secondary}
          disabled={disabled || value.groups.length >= 50}
          onClick={() => {
            const recipients = groupRecipients(emptyAlertRecipients());
            onChange({
              ...value,
              groups: [
                ...value.groups,
                {
                  id: crypto.randomUUID(),
                  name: tr("newGroup"),
                  description: "",
                  enabled: true,
                  recipients,
                },
              ],
            });
          }}
        >
          {tr("addGroup")}
        </button>
      </header>
      {!value.groups.length && (
        <p className="text-xs text-text-secondary">{tr("noGroups")}</p>
      )}
      {value.groups.map((group) => (
        <details
          key={group.id}
          className="rounded-xl border border-border-subtle p-3"
        >
          <summary className="cursor-pointer text-sm">
            {group.name} · {tr(group.enabled ? "enabled" : "disabled")} ·{" "}
            {tr("usage", { count: references(group.id) })}
          </summary>
          <fieldset disabled={disabled} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>{tr("name")}</span>
                <input
                  maxLength={100}
                  className={formStyles.input}
                  value={group.name}
                  onChange={(event) =>
                    update({ ...group, name: event.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span>{tr("description")}</span>
                <input
                  maxLength={500}
                  className={formStyles.input}
                  value={group.description}
                  onChange={(event) =>
                    update({ ...group, description: event.target.value })
                  }
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={group.enabled}
                onChange={(event) =>
                  update({ ...group, enabled: event.target.checked })
                }
                className="accent-primary"
              />
              {tr("enabled")}
            </label>
            <AlertRecipientEditor
              directory={directory}
              value={{ ...group.recipients, groupIds: [] }}
              disabled={disabled}
              onChange={(selector) =>
                update({ ...group, recipients: groupRecipients(selector) })
              }
            />
            {pendingDelete === group.id ? (
              <p className="space-x-2 text-xs text-status-warning">
                {tr(references(group.id) ? "groupInUse" : "deleteGroupConfirm")}{" "}
                {!references(group.id) && (
                  <button
                    type="button"
                    className={formStyles.secondary}
                    onClick={() => {
                      onChange({
                        ...value,
                        groups: value.groups.filter(
                          (item) => item.id !== group.id,
                        ),
                      });
                      setPendingDelete(null);
                    }}
                  >
                    {t("common.delete")}
                  </button>
                )}
                <button
                  type="button"
                  className={formStyles.secondary}
                  onClick={() => setPendingDelete(null)}
                >
                  {t("common.cancel")}
                </button>
              </p>
            ) : (
              <button
                type="button"
                className={formStyles.secondary}
                onClick={() => setPendingDelete(group.id)}
              >
                {t("common.delete")}
              </button>
            )}
          </fieldset>
        </details>
      ))}
    </section>
  );
}
