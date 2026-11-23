/** Per-service grants are separate from global administrative RBAC permissions. */
export const SERVICE_PERMISSIONS = [
  "service:view",
  "service:console:view",
  "service:console:send",
  "service:power:start",
  "service:power:stop",
  "service:power:restart",
  "service:files:read",
  "service:files:write",
  "service:backups:create",
  "service:settings:update",
] as const;

export type ServicePermission = (typeof SERVICE_PERMISSIONS)[number];

export interface ServiceMemberSummary {
  userId: number;
  permissions: ServicePermission[];
  createdAt: string;
  updatedAt: string;
  user?: { id: number; username: string };
}
