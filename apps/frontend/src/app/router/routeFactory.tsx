import type { ReactNode } from "react";
import type { RouteObject } from "react-router-dom";
import { AdminRoute } from "./guards/AdminRoute";
import { AdminPermissionRoute } from "./guards/AdminPermissionRoute";
import type { PermissionMatch } from "@/shared/lib/permissions/matchesPermissions";

export const adminRoute = (
  path: string,
  permission: string | readonly string[],
  page: ReactNode,
  permissionMatch: PermissionMatch = "all",
): RouteObject => ({
  path,
  element: (
    <AdminRoute>
      <AdminPermissionRoute
        permission={permission}
        permissionMatch={permissionMatch}
      >
        {page}
      </AdminPermissionRoute>
    </AdminRoute>
  ),
});
