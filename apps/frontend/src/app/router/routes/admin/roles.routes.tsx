import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminRolesPage = lazy(() =>
  import("@/pages/admin/roles/AdminRolesPage").then((module) => ({
    default: module.AdminRolesPage,
  })),
);
const AdminRoleCreatePage = lazy(() =>
  import("@/pages/admin/roles/AdminRoleCreatePage").then((module) => ({
    default: module.AdminRoleCreatePage,
  })),
);
const AdminRoleEditPage = lazy(() =>
  import("@/pages/admin/roles/AdminRoleEditPage").then((module) => ({
    default: module.AdminRoleEditPage,
  })),
);
const AdminRoleComparePage = lazy(() =>
  import("@/pages/admin/roles/AdminRoleComparePage").then((module) => ({
    default: module.AdminRoleComparePage,
  })),
);

export const rolesRoutes: RouteObject[] = [
  adminRoute("/admin/roles", "role:read", <AdminRolesPage />),
  adminRoute(
    "/admin/roles/new",
    ["role:read", "role:manage"],
    <AdminRoleCreatePage />,
  ),
  adminRoute(
    "/admin/roles/:id/edit",
    ["role:read", "role:manage"],
    <AdminRoleEditPage />,
  ),
  adminRoute("/admin/roles/compare", "role:read", <AdminRoleComparePage />),
];
