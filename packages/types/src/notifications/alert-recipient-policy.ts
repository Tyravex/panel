import type {
  AlertManagementConfiguration,
  AlertRecipientCandidate,
  AlertRecipientDecision,
  AlertRecipientSelector,
  AlertRulePolicy,
} from "./alert-management.types";
import { systemAlertRequiredPermission } from "./notification-metadata";

/** Shared by actual dispatch and the simulator. Targeting selects recipients; it never grants RBAC. */
export function alertRecipientDecision(
  candidate: AlertRecipientCandidate,
  event: string,
  legacyPermissions: readonly string[],
  management: AlertManagementConfiguration,
  rule?: AlertRulePolicy,
): AlertRecipientDecision {
  const denied = (
    reason: AlertRecipientDecision["reason"],
  ): AlertRecipientDecision => ({ selected: false, mandatory: false, reason });
  if (!candidate.active) return denied("inactive");
  if (!candidate.permissions.includes(systemAlertRequiredPermission(event)))
    return denied("permission");
  if (rule && !rule.enabled) return denied("ruleDisabled");
  const matches = (
    selector: AlertRecipientSelector,
    nested = true,
  ): boolean => {
    if (selector.excludedUserIds.includes(candidate.id)) return false;
    return (
      selector.userIds.includes(candidate.id) ||
      selector.roleIds.some((id) => candidate.roleIds.includes(id)) ||
      selector.permissions.some((permission) =>
        candidate.permissions.includes(permission),
      ) ||
      (nested &&
        selector.groupIds.some((id) => {
          const group = management.groups.find(
            (item) => item.id === id && item.enabled,
          );
          return (
            !!group && matches({ ...group.recipients, groupIds: [] }, false)
          );
        }))
    );
  };
  const mandatory = !!rule && matches(rule.mandatoryRecipients);
  if (mandatory)
    return { selected: true, mandatory: true, reason: "mandatory" };
  if (
    rule?.recipients.excludedUserIds.includes(candidate.id) ||
    management.defaultRecipients?.excludedUserIds.includes(candidate.id)
  )
    return denied("excluded");
  const inherited = management.defaultRecipients
    ? matches(management.defaultRecipients)
    : legacyPermissions.some((permission) =>
        candidate.permissions.includes(permission),
      );
  const selected =
    !rule || rule.recipientMode === "inherit"
      ? inherited
      : rule.recipientMode === "extend"
        ? inherited || matches(rule.recipients)
        : matches(rule.recipients);
  return selected
    ? { selected: true, mandatory: false, reason: "selected" }
    : denied("notSelected");
}
