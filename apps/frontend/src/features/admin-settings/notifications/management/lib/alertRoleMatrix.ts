import {
  alertRecipientDecision,
  type AlertManagementConfiguration,
  type AlertSettings,
  type SystemAlertEvent,
  type AlertRecipientDirectory,
} from "@shared/types";
import { alertRuleDefaults } from "./alertRuleDefaults";
export function updateAlertRoleTargets(
  value: AlertManagementConfiguration,
  settings: AlertSettings,
  event: SystemAlertEvent,
  roleIds: readonly string[],
  selected: boolean,
): AlertManagementConfiguration {
  const rule =
    value.rules.find((item) => item.event === event) ??
    alertRuleDefaults(event, settings);
  const ids = selected
    ? [...new Set([...rule.recipients.roleIds, ...roleIds])]
    : rule.recipients.roleIds.filter((id) => !roleIds.includes(id));
  return {
    ...value,
    rules: [
      ...value.rules.filter((item) => item.event !== event),
      {
        ...rule,
        recipientMode:
          rule.recipientMode === "inherit" ? "extend" : rule.recipientMode,
        recipients: { ...rule.recipients, roleIds: ids },
      },
    ],
  };
}
/** This indicates inherited role criteria, not a grant to every member; individual exclusions still apply. */
export function inheritedAlertRole(
  value: AlertManagementConfiguration,
  settings: AlertSettings,
  event: SystemAlertEvent,
  role: AlertRecipientDirectory["roles"][number],
) {
  const rule =
    value.rules.find((item) => item.event === event) ??
    alertRuleDefaults(event, settings);
  return alertRecipientDecision(
    {
      id: 0,
      active: true,
      roleIds: [role.id],
      permissions: role.permissions.map((item) => item.name),
    },
    event,
    settings.recipientPermissions ?? ["system:read"],
    value,
    rule,
  ).selected;
}
