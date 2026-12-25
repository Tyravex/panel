import { lazy } from "react";
import { type RouteObject } from "react-router-dom";
import { MainLayout } from "@/layouts/MainLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
const AdminOverviewPage = lazy(() =>
  import("@/pages/admin/AdminOverviewPage").then((module) => ({
    default: module.AdminOverviewPage,
  })),
);
import { ProtectedRoute } from "./guards/ProtectedRoute";
import { AdminRoute } from "./guards/AdminRoute";
import { authRoutes } from "./routes/auth.routes";
import { accountRoutes } from "./routes/account.routes";
import { usersRoutes } from "./routes/admin/users.routes";
import { rolesRoutes } from "./routes/admin/roles.routes";
import { infrastructureRoutes } from "./routes/admin/infrastructure.routes";
import { pluginsRoutes } from "./routes/admin/plugins.routes";
import { systemRoutes } from "./routes/admin/system.routes";
import { updatesRoutes } from "./routes/admin/updates.routes";
import { servicesRoutes } from "./routes/admin/services.routes";
import { eggsRoutes } from "./routes/admin/eggs.routes";
import { getFrontendPlugins } from "@/features/plugins/sdk/registry";

export const appRoutes: RouteObject[] = [
  { element: <AuthLayout />, children: authRoutes },
  {
    element: (
      <ProtectedRoute>
        <MainLayout />
      </ProtectedRoute>
    ),
    children: [
      ...accountRoutes,
      {
        path: "/admin",
        element: (
          <AdminRoute>
            <AdminOverviewPage />
          </AdminRoute>
        ),
      },
      ...usersRoutes,
      ...rolesRoutes,
      ...infrastructureRoutes,
      ...pluginsRoutes,
      ...systemRoutes,
      ...updatesRoutes,
      ...servicesRoutes,
      ...eggsRoutes,
      ...getFrontendPlugins().flatMap((plugin) => plugin.routes?.() ?? []),
    ],
  },
];
