import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminUsersPage = lazy(() =>
  import("@/pages/admin/users/AdminUsersPage").then((module) => ({
    default: module.AdminUsersPage,
  })),
);
const AdminUserCreatePage = lazy(() =>
  import("@/pages/admin/users/AdminUserCreatePage").then((module) => ({
    default: module.AdminUserCreatePage,
  })),
);
const AdminUserDetailsPage = lazy(() =>
  import("@/pages/admin/users/AdminUserDetailsPage").then((module) => ({
    default: module.AdminUserDetailsPage,
  })),
);
const AdminUserEditPage = lazy(() =>
  import("@/pages/admin/users/AdminUserEditPage").then((module) => ({
    default: module.AdminUserEditPage,
  })),
);
const AdminUserRolesPage = lazy(() =>
  import("@/pages/admin/users/AdminUserRolesPage").then((module) => ({
    default: module.AdminUserRolesPage,
  })),
);

export const usersRoutes: RouteObject[] = [
  adminRoute("/admin/users", "user:read", <AdminUsersPage />),
  adminRoute("/admin/users/new", "user:create", <AdminUserCreatePage />),
  adminRoute("/admin/users/:id", "user:read", <AdminUserDetailsPage />),
  adminRoute("/admin/users/:id/edit", "user:manage", <AdminUserEditPage />),
  adminRoute(
    "/admin/users/:id/roles",
    ["user:read", "role:read"],
    <AdminUserRolesPage />,
  ),
];
