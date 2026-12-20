import type {
  ServiceSection,
  WorkspaceService,
} from "../service-workspace.types";
import type { ServicePermission } from "@shared/types";
export function hasServicePermission(
  service: WorkspaceService | undefined,
  permission: ServicePermission,
): boolean {
  return (
    !service?.access ||
    service.access.isOwner ||
    service.access.permissions.includes(permission)
  );
}
export const serviceSectionPermissions: Partial<
  Record<ServiceSection, ServicePermission>
> = {
  notifications: "service:view",
  files: "service:files:read",
  environment: "service:environment:view",
  "proxy-config": "service:software:view",
  software: "service:software:view",
  backups: "service:backups:view",
  schedules: "service:schedules:view",
  members: "service:members:view",
  databases: "service:databases:view",
  operations: "service:operations:view",
  sftp: "service:sftp:connect",
  settings: "service:settings:view",
  appearance: "service:appearance:view",
  network: "service:network:view",
  domains: "service:domains:view",
  worlds: "service:minecraft:worlds:view",
  players: "service:minecraft:players:view",
  "minecraft-config": "service:minecraft:configuration:view",
  "minecraft-identity": "service:minecraft:configuration:view",
  "minecraft-diagnostics": "service:minecraft:diagnostics:view",
  "minecraft-extensions": "service:minecraft:extensions:view",
  "minecraft-modpacks": "service:minecraft:extensions:view",
};
export const sectionWritePermissions: Partial<
  Record<ServiceSection, ServicePermission[]>
> = {
  files: ["service:files:write"],
  members: ["service:members:manage"],
  environment: ["service:environment:manage"],
  "proxy-config": ["service:software:manage"],
  software: ["service:software:manage"],
  backups: [
    "service:backups:create",
    "service:backups:restore",
    "service:backups:delete",
  ],
  schedules: ["service:schedules:manage"],
  databases: ["service:databases:manage"],
  operations: ["service:operations:manage"],
  sftp: ["service:sftp:write"],
  worlds: ["service:minecraft:manage", "service:minecraft:worlds:delete"],
  players: [
    "service:minecraft:moderate",
    "service:minecraft:op",
    "service:minecraft:teleport",
    "service:minecraft:gameplay",
    "service:minecraft:give",
  ],
  "minecraft-config": ["service:minecraft:manage"],
  "minecraft-identity": ["service:minecraft:manage"],
  "minecraft-extensions": ["service:minecraft:extensions"],
  "minecraft-modpacks": ["service:minecraft:extensions"],
  "minecraft-diagnostics": ["service:minecraft:manage"],
  domains: ["service:domains:manage"],
  appearance: ["service:appearance:manage"],
  settings: ["service:settings:update"],
};
export function isServiceSectionReadOnly(
  service: WorkspaceService,
  section: ServiceSection,
) {
  const writes = sectionWritePermissions[section];
  return (
    !!writes?.length &&
    !writes.some((permission) => hasServicePermission(service, permission))
  );
}
export function canUseServiceSection(
  service: WorkspaceService,
  section: ServiceSection,
): boolean {
  if (
    section === "proxy-config" &&
    !hasServicePermission(service, "service:network:view")
  )
    return false;
  return hasServicePermission(
    service,
    serviceSectionPermissions[section] ?? "service:view",
  );
}
