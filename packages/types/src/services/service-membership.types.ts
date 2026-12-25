/** Per-service grants are separate from global administrative RBAC permissions. */
export const SERVICE_PERMISSIONS = [
  "service:view",
  "service:resources:view",
  "service:network:view",
  "service:domains:view",
  "service:domains:manage",
  "service:settings:view",
  "service:appearance:view",
  "service:appearance:manage",
  "service:console:view",
  "service:console:send",
  "service:power:start",
  "service:power:stop",
  "service:power:restart",
  "service:files:read",
  "service:files:write",
  "service:backups:create",
  "service:settings:update",
  "service:files:secrets",
  "service:backups:view",
  "service:backups:download",
  "service:backups:restore",
  "service:backups:delete",
  "service:environment:view",
  "service:environment:manage",
  "service:software:view",
  "service:software:manage",
  "service:members:manage",
  "service:members:view",
  "service:databases:view",
  "service:databases:manage",
  "service:databases:credentials",
  "service:databases:delete",
  "service:databases:data:view",
  "service:databases:export",
  "service:databases:import",
  "service:databases:backups:view",
  "service:databases:backups:create",
  "service:databases:backups:download",
  "service:databases:backups:restore",
  "service:databases:backups:delete",
  "service:databases:backups:manage",
  "service:operations:view",
  "service:operations:manage",
  "service:sftp:connect",
  "service:sftp:read",
  "service:sftp:write",
  "service:schedules:view",
  "service:schedules:manage",
  "service:minecraft:manage",
  "service:minecraft:players:view",
  "service:minecraft:worlds:view",
  "service:minecraft:configuration:view",
  "service:minecraft:diagnostics:view",
  "service:minecraft:extensions:view",
  "service:minecraft:moderate",
  "service:minecraft:op",
  "service:minecraft:worlds:delete",
  "service:minecraft:teleport",
  "service:minecraft:gameplay",
  "service:minecraft:give",
  "service:minecraft:extensions",
] as const;

export type ServicePermission = (typeof SERVICE_PERMISSIONS)[number];

export const SERVICE_PERMISSION_DEPENDENCIES: Partial<
  Record<ServicePermission, readonly ServicePermission[]>
> = {
  "service:domains:manage": ["service:domains:view"],
  "service:settings:update": ["service:settings:view"],
  "service:appearance:manage": ["service:appearance:view"],
  "service:members:manage": ["service:members:view"],
  "service:minecraft:manage": [
    "service:minecraft:worlds:view",
    "service:minecraft:configuration:view",
    "service:minecraft:diagnostics:view",
  ],
  "service:minecraft:moderate": ["service:minecraft:players:view"],
  "service:minecraft:op": ["service:minecraft:players:view"],
  "service:minecraft:teleport": ["service:minecraft:players:view"],
  "service:minecraft:gameplay": ["service:minecraft:players:view"],
  "service:minecraft:give": ["service:minecraft:players:view"],
  "service:minecraft:worlds:delete": ["service:minecraft:worlds:view"],
  "service:minecraft:extensions": ["service:minecraft:extensions:view"],
  "service:console:send": ["service:console:view"],
  "service:files:write": ["service:files:read"],
  "service:backups:create": ["service:backups:view"],
  "service:backups:download": ["service:backups:view"],
  "service:backups:restore": ["service:backups:view"],
  "service:backups:delete": ["service:backups:view"],
  "service:environment:manage": ["service:environment:view"],
  "service:software:manage": ["service:software:view"],
  "service:databases:manage": ["service:databases:view"],
  "service:databases:credentials": ["service:databases:view"],
  "service:databases:delete": ["service:databases:view"],
  "service:databases:data:view": ["service:databases:view"],
  "service:databases:export": [
    "service:databases:backups:view",
    "service:databases:backups:download",
  ],
  "service:databases:import": ["service:databases:backups:view"],
  "service:databases:backups:view": ["service:databases:view"],
  "service:databases:backups:create": ["service:databases:backups:view"],
  "service:databases:backups:download": ["service:databases:backups:view"],
  "service:databases:backups:restore": ["service:databases:backups:view"],
  "service:databases:backups:delete": ["service:databases:backups:view"],
  "service:databases:backups:manage": [
    "service:databases:backups:view",
    "service:databases:backups:create",
  ],
  "service:operations:manage": ["service:operations:view"],
  "service:schedules:manage": ["service:schedules:view"],
  "service:sftp:read": ["service:sftp:connect"],
  "service:sftp:write": ["service:sftp:connect", "service:sftp:read"],
};

/** Adds navigation/read prerequisites, never secret-reading permissions. */
export function withServicePermissionDependencies(
  input: readonly ServicePermission[],
): ServicePermission[] {
  // Set iteration visits newly added dependencies too, so chained read prerequisites are included.
  const permissions = new Set<ServicePermission>(["service:view", ...input]);
  for (const permission of permissions)
    for (const dependency of SERVICE_PERMISSION_DEPENDENCIES[permission] ?? [])
      permissions.add(dependency);
  return [...permissions];
}

export function withoutServicePermission(
  input: readonly ServicePermission[],
  removed: ServicePermission,
): ServicePermission[] {
  const permissions = new Set(input);
  permissions.delete(removed);
  let changed = true;
  while (changed) {
    changed = false;
    for (const permission of permissions)
      if (
        (SERVICE_PERMISSION_DEPENDENCIES[permission] ?? []).some(
          (key) => !permissions.has(key),
        )
      ) {
        permissions.delete(permission);
        changed = true;
      }
  }
  return [...permissions];
}

export interface ServiceMemberSummary {
  userId: number;
  permissions: ServicePermission[];
  createdAt: string;
  updatedAt: string;
  user?: { id: number; username: string };
}

export interface ServiceAccessSummary {
  serviceId: string;
  ownerId: number | null;
  isOwner: boolean;
  permissions: ServicePermission[];
}

export interface ServiceInvitationSummary {
  id: string;
  serviceId: string;
  serviceName?: string;
  inviterUsername?: string;
  serviceCategoryKey?: string;
  username: string;
  permissions: ServicePermission[];
  expiresAt: string;
  createdAt: string;
}

/** Templates deliberately exclude secret access and membership delegation. */
export const SERVICE_PERMISSION_PRESETS = {
  observer: ["service:view"],
  operator: [
    "service:view",
    "service:console:view",
    "service:console:send",
    "service:power:start",
    "service:power:stop",
    "service:power:restart",
  ],
  developer: [
    "service:view",
    "service:console:view",
    "service:files:read",
    "service:files:write",
    "service:software:view",
    "service:environment:view",
  ],
} as const satisfies Record<string, readonly ServicePermission[]>;
