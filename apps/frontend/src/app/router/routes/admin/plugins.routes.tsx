import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminPluginsPage = lazy(() =>
  import("@/pages/admin/plugins/AdminPluginsPage").then((module) => ({
    default: module.AdminPluginsPage,
  })),
);
const AdminPluginDetailsPage = lazy(() =>
  import("@/pages/admin/plugins/AdminPluginDetailsPage").then((module) => ({
    default: module.AdminPluginDetailsPage,
  })),
);
const AdminMarketplacePage = lazy(() =>
  import("@/pages/admin/marketplace/AdminMarketplacePage").then((module) => ({
    default: module.AdminMarketplacePage,
  })),
);

export const pluginsRoutes: RouteObject[] = [
  adminRoute("/admin/plugins", "plugin:read", <AdminPluginsPage />),
  adminRoute("/admin/plugins/:id", "plugin:read", <AdminPluginDetailsPage />),
  adminRoute(
    "/admin/plugins/marketplace",
    "plugin:read",
    <AdminMarketplacePage />,
  ),
];
