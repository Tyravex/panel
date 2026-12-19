import type { AuditModule, AuditTone } from "./audit.types";

export const AUDIT_MODULE_TARGETS: Record<AuditModule, readonly string[]> = {
  accounts: ["USER"],
  roles: ["ROLE"],
  services: ["SERVICE"],
  infrastructure: ["NODE", "REGION", "LOCATION", "DOMAIN"],
  eggs: ["EGG", "EGG_REPOSITORY", "EGG_TAG"],
  plugins: ["PLUGIN", "Plugin"],
  appearance: ["ARTWORK_ASSET", "ARTWORK_CHOICE", "PANEL_THEME"],
  system: ["PANEL_SETTING"],
};

const groups: Record<AuditModule, readonly string[]> = {
  accounts: [
    "ACCOUNT_PASSKEY_ADDED",
    "ACCOUNT_IDENTITY_LINKED",
    "ACCOUNT_LOGIN_METHOD_REMOVED",
    "AUTH_LOGIN_FAILED",
    "AUTH_LOGIN_BLOCKED",
    "ACCOUNT_MFA_ENABLED",
    "ACCOUNT_MFA_DISABLED",
    "ACCOUNT_MFA_RECOVERY_REGENERATED",
    "ACCOUNT_SESSION_REVOKED",
    "ACCOUNT_SESSIONS_REVOKED",
    "ACCOUNT_PASSWORD_RESET",
    "ACCOUNT_EMAIL_VERIFIED",
    "USER_CREATED",
    "USER_UPDATED",
    "USER_ENABLED",
    "USER_DISABLED",
    "ACCOUNT_PASSWORD_CHANGED",
    "SESSION_IDLE_TIMEOUT_UPDATED",
  ],
  roles: [
    "ROLE_CREATED",
    "ROLE_UPDATED",
    "ROLE_DELETED",
    "ROLE_ASSIGNED",
    "ROLE_REVOKED",
    "PLUGIN_ROLE_BOUND",
    "PLUGIN_ROLE_TICKETS_ENABLED",
  ],
  services: [
    "SERVICE_INVITATION_DECLINED",
    "SERVICE_CREATED",
    "SERVICE_UPDATED",
    "SERVICE_CONFIGURATION_UPDATED",
    "SERVICE_OWNER_CHANGED",
    "SERVICE_EGG_ASSIGNED",
    "SERVICE_EGG_UPDATED",
    "SERVICE_INSTALL_PREPARED",
    "SERVICE_INSTALL_CANCELLED_BEFORE_SEND",
    "SERVICE_OPERATION_RECONCILED",
    "SERVICE_WORKSPACE_REQUESTED",
    "SERVICE_MINECRAFT_CONFIGURED",
    "SERVICE_ENVIRONMENT_UPDATED",
    "SERVICE_PROJECT_FILE_UPLOADED",
    "SERVICE_PROJECT_FILE_REMOVED",
    "SERVICE_SCHEDULE_CREATED",
    "SERVICE_SCHEDULE_UPDATED",
    "SERVICE_SCHEDULE_DELETED",
    "SERVICE_DOMAIN_ADDED",
    "SERVICE_DOMAIN_UPDATED",
    "SERVICE_DOMAIN_REMOVAL_REQUESTED",
  ],
  infrastructure: [
    "NODE_UPDATED",
    "NODE_DELETED",
    "NODE_CONNECTION_UPDATED",
    "NODE_ADDRESS_ADDED",
    "NODE_ADDRESS_UPDATED",
    "NODE_ADDRESS_REMOVED",
    "NODE_PORT_ENABLED",
    "NODE_PORT_DISABLED",
    "NODE_PORT_REMOVED",
    "NODE_PORT_POOL_ADDED",
    "NODE_PORT_POOL_UPDATED",
    "NODE_PORT_POOL_REMOVED",
    "NODE_PORT_RESERVED",
    "NODE_PORT_RELEASED",
    "REGION_CREATED",
    "REGION_UPDATED",
    "REGION_DELETED",
    "LOCATION_CREATED",
    "LOCATION_UPDATED",
    "LOCATION_DELETED",
    "DOMAIN_SETTINGS_UPDATED",
    "DOMAIN_ZONE_UPDATED",
    "DOMAIN_NODE_ENDPOINT_UPDATED",
    "DOMAIN_ENTITLEMENTS_UPDATED",
    "DOMAIN_ENTITLEMENTS_RESET",
  ],
  eggs: [
    "EGG_IMPORTED",
    "EGG_CUSTOM_SUBMITTED",
    "EGG_STATUS_CHANGED",
    "EGG_REMOVED",
    "EGG_ARTWORK_IMPORTED",
    "EGG_REPOSITORY_CREATED",
    "EGG_REPOSITORY_UPDATED",
    "EGG_REPOSITORY_STATUS_CHANGED",
    "EGG_REPOSITORY_SYNCED",
    "EGG_REPOSITORY_ARCHIVED",
    "EGG_TAG_CREATED",
    "EGG_TAG_UPDATED",
    "EGG_TAG_DELETED",
    "EGG_TAGS_UPDATED",
  ],
  plugins: [
    "LOGIN_PROVIDER_UPDATED",
    "PLUGIN_UPDATED",
    "PLUGIN_LOCAL_INSTALLED",
    "PLUGIN_LOCAL_UNINSTALLED",
    "PLUGIN_LOCAL_UPDATED",
    "PLUGIN_ENABLED",
    "PLUGIN_DISABLED",
    "PLUGIN_UNINSTALLED",
    "PLUGIN_INSTALLED",
  ],
  appearance: [
    "ARTWORK_CREATED",
    "ARTWORK_UPDATED",
    "ARTWORK_ASSET_REMOVED",
    "ARTWORK_CHOICE_REMOVED",
    "THEME_CREATED",
    "THEME_UPDATED",
    "THEME_DEFAULT_CHANGED",
  ],
  system: [
    "LOGIN_METHOD_POLICY_UPDATED",
    "PANEL_UPDATE_CHECKED",
    "PANEL_UPDATE_REQUESTED",
    "PANEL_UPDATE_FINISHED",
    "SYSTEM_CONFIGURATION_UPDATED",
    "PANEL_BACKUP_CREATED",
    "PANEL_BACKUP_VERIFIED",
    "PANEL_BACKUP_DOWNLOADED",
    "PANEL_BRANDING_CHANGED",
    "PANEL_BRANDING_STORAGE_CLEANUP_REQUESTED",
    "PANEL_BRANDING_STORAGE_CLEANED",
    "PANEL_BRANDING_STORAGE_CLEANUP_FAILED",
    "REGISTRATION_SETTING_CHANGED",
    "DEFAULT_ROLE_CHANGED",
    "OFFICIAL_EGG_AUTO_UPDATE_CHANGED",
    "AUDIT_RETENTION_UPDATED",
  ],
};

export const AUDIT_ACTIONS = Object.entries(groups).flatMap(
  ([module, actions]) =>
    actions.map((action) => ({ action, module: module as AuditModule })),
);

export function canonicalAuditAction(action: string): string {
  return action.startsWith("plugin.")
    ? action.replaceAll(".", "_").toUpperCase()
    : action;
}
export function auditActionVariants(action: string): string[] {
  const canonical = canonicalAuditAction(action);
  return /^PLUGIN_(ENABLED|DISABLED|INSTALLED|UNINSTALLED)$/.test(canonical)
    ? [canonical, canonical.toLowerCase().replace("_", ".")]
    : [action];
}
export function auditModule(action: string, targetType: string): AuditModule {
  return (
    AUDIT_ACTIONS.find((item) => item.action === canonicalAuditAction(action))
      ?.module ??
    (Object.entries(AUDIT_MODULE_TARGETS).find(([, types]) =>
      types.includes(targetType),
    )?.[0] as AuditModule | undefined) ??
    "system"
  );
}
export function auditTone(action: string): AuditTone {
  const value = canonicalAuditAction(action);
  if (/(DELETED|REMOVED|UNINSTALLED)$/.test(value)) return "delete";
  if (
    /(DISABLED|REVOKED|ARCHIVED|CANCELLED_BEFORE_SEND|RELEASED|REMOVAL_REQUESTED)$/.test(
      value,
    )
  )
    return "warning";
  if (
    /(CREATED|ADDED|ENABLED|ASSIGNED|IMPORTED|INSTALLED|UPLOADED|RESERVED)$/.test(
      value,
    )
  )
    return "create";
  if (/(SETTING|BRANDING|DEFAULT_ROLE|AUTO_UPDATE|RETENTION)/.test(value))
    return "settings";
  return "update";
}
