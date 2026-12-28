import { createContext, useContext } from "react";
import type { WorkspaceService } from "./types";
import { hasServicePermission } from "./access";

export const ServiceAccessContext = createContext<WorkspaceService | undefined>(
  undefined,
);
export function useServicePermission(
  permission: import("@shared/types").ServicePermission,
) {
  return hasServicePermission(useContext(ServiceAccessContext), permission);
}
