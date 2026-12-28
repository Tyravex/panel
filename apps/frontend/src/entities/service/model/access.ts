import type { WorkspaceService } from "./types";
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
