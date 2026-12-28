import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  matchesPermissions,
  type PermissionMatch,
} from "@/shared/lib/permissions/matchesPermissions";

interface AdminPermissionRouteProps {
  permission: string | readonly string[];
  permissionMatch?: PermissionMatch;
  children: ReactNode;
}
export const AdminPermissionRoute = ({
  permission,
  permissionMatch,
  children,
}: AdminPermissionRouteProps) => {
  const user = useAuthStore((state) => state.user);
  // Route-level checks prevent direct URL access; the backend must enforce permissions too.
  if (
    !user ||
    !matchesPermissions(user.permissions ?? [], permission, permissionMatch)
  ) {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
};
