import { createContext, useContext } from "react";
import type { WorkspaceService } from "../workspace/service-workspace.types";
import { hasServicePermission } from "../workspace/navigation/sectionPermission";

export const ServiceAccessContext = createContext<WorkspaceService | undefined>(
  undefined,
);
export function useServicePermission(
  permission: import("@shared/types").ServicePermission,
) {
  return hasServicePermission(useContext(ServiceAccessContext), permission);
}
