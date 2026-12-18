import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SYSTEM_ALERT_EVENTS,
  systemAlertRequiredPermission,
  type AlertManagementConfiguration,
  type AlertRecipientDirectory,
  type AlertSettings,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { alertEventField, alertRuleDefaults } from "../lib/alertRuleDefaults";
import {
  inheritedAlertRole,
  updateAlertRoleTargets,
} from "../lib/alertRoleMatrix";
export function AlertRoleMatrix({
  value,
  settings,
  directory,
  disabled,
  onChange,
}: {
  value: AlertManagementConfiguration;
  settings: AlertSettings;
  directory: AlertRecipientDirectory | undefined;
  disabled: boolean;
  onChange: (value: AlertManagementConfiguration) => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [search, setSearch] = useState("");
  const visibleRoles =
    directory?.roles.filter((role) =>
      role.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    ) ?? [];
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-sm">{tr("roleMatrix")}</h3>
      <p className="text-xs text-text-secondary">{tr("roleMatrixHelp")}</p>
      <input
        aria-label={tr("searchRoles")}
        className={formStyles.input}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={tr("searchRoles")}
      />
      {!directory?.canReadRoles ? (
        <p className="text-xs text-status-warning">
          {tr("roleAccessRequired")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border-subtle">
          <table className="w-full text-xs text-left">
            <thead>
              <tr>
                <th className="p-2">{tr("role")}</th>
                {SYSTEM_ALERT_EVENTS.map((event) => (
                  <th className="p-2" key={event}>
                    {t(
                      `adminSettings.configuration.fields.${alertEventField[event]}`,
                    )}
                    {(() => {
                      const eligible = visibleRoles.filter((role) =>
                        role.permissions.some(
                          (permission) =>
                            permission.name ===
                            systemAlertRequiredPermission(event),
                        ),
                      );
                      const rule =
                        value.rules.find((item) => item.event === event) ??
                        alertRuleDefaults(event, settings);
                      const count = eligible.filter((role) =>
                        rule.recipients.roleIds.includes(role.id),
                      ).length;
                      return (
                        <label className="mt-1 flex items-center gap-1 font-normal">
                          <input
                            type="checkbox"
                            aria-label={`${tr("selectVisibleRoles")}: ${event}`}
                            aria-checked={
                              count > 0 && count < eligible.length
                                ? "mixed"
                                : count > 0
                            }
                            ref={(element) => {
                              if (element)
                                element.indeterminate =
                                  count > 0 && count < eligible.length;
                            }}
                            checked={
                              eligible.length > 0 && count === eligible.length
                            }
                            disabled={disabled || !eligible.length}
                            onChange={(input) =>
                              onChange(
                                updateAlertRoleTargets(
                                  value,
                                  settings,
                                  event,
                                  eligible.map((role) => role.id),
                                  input.target.checked,
                                ),
                              )
                            }
                          />
                          {count}/{eligible.length}
                        </label>
                      );
                    })()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {visibleRoles.map((role) => (
                <tr key={role.id}>
                  <th className="p-2 font-normal">
                    {role.name} · {role._count.users}
                  </th>
                  {SYSTEM_ALERT_EVENTS.map((event) => {
                    const rule =
                      value.rules.find((item) => item.event === event) ??
                      alertRuleDefaults(event, settings);
                    const available = role.permissions.some(
                      (permission) =>
                        permission.name ===
                        systemAlertRequiredPermission(event),
                    );
                    const explicit = rule.recipients.roleIds.includes(role.id),
                      inherited =
                        !explicit &&
                        inheritedAlertRole(value, settings, event, role);
                    return (
                      <td key={event} className="p-2">
                        <input
                          type="checkbox"
                          aria-label={`${role.name}: ${t(`adminSettings.configuration.fields.${alertEventField[event]}`)}`}
                          disabled={disabled || (!available && !explicit)}
                          aria-checked={inherited ? "mixed" : explicit}
                          ref={(element) => {
                            if (element) element.indeterminate = inherited;
                          }}
                          title={
                            !available
                              ? tr("missingPermission")
                              : tr(inherited ? "inheritedRole" : "explicitRole")
                          }
                          checked={rule.recipients.roleIds.includes(role.id)}
                          className="accent-primary"
                          onChange={(input) =>
                            onChange(
                              updateAlertRoleTargets(
                                value,
                                settings,
                                event,
                                [role.id],
                                input.target.checked,
                              ),
                            )
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
