import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminNetworkPage = lazy(() =>
  import("@/pages/admin/network/AdminNetworkPage").then((module) => ({
    default: module.AdminNetworkPage,
  })),
);
const AdminNetworkLandingPage = lazy(() =>
  import("@/pages/admin/network/AdminNetworkLandingPage").then((module) => ({
    default: module.AdminNetworkLandingPage,
  })),
);
import {
  networkPath,
  networkViews,
  NETWORK_READ_PERMISSIONS,
} from "@/features/admin-network/config/networkNavigation";
const AdminRegionsPage = lazy(() =>
  import("@/pages/admin/regions/AdminRegionsPage").then((module) => ({
    default: module.AdminRegionsPage,
  })),
);
const AdminLocationsPage = lazy(() =>
  import("@/pages/admin/locations/AdminLocationsPage").then((module) => ({
    default: module.AdminLocationsPage,
  })),
);
const AdminNodesPage = lazy(() =>
  import("@/pages/admin/nodes/AdminNodesPage").then((module) => ({
    default: module.AdminNodesPage,
  })),
);
const AdminNodeCreatePage = lazy(() =>
  import("@/pages/admin/nodes/AdminNodeCreatePage").then((module) => ({
    default: module.AdminNodeCreatePage,
  })),
);
const AdminNodeDetailsPage = lazy(() =>
  import("@/pages/admin/nodes/AdminNodeDetailsPage").then((module) => ({
    default: module.AdminNodeDetailsPage,
  })),
);

export const infrastructureRoutes: RouteObject[] = [
  adminRoute(
    "/admin/network",
    NETWORK_READ_PERMISSIONS,
    <AdminNetworkLandingPage />,
    "any",
  ),
  ...networkViews.map((view) =>
    adminRoute(
      networkPath(view),
      view === "overview"
        ? NETWORK_READ_PERMISSIONS
        : view === "domains"
          ? "domain:read"
          : ["node:read", "network:read"],
      <AdminNetworkPage view={view} />,
      view === "overview" ? "any" : "all",
    ),
  ),
  adminRoute("/admin/regions", "region:manage", <AdminRegionsPage />),
  adminRoute("/admin/locations", "location:manage", <AdminLocationsPage />),
  adminRoute("/admin/nodes", "node:read", <AdminNodesPage />),
  adminRoute(
    "/admin/nodes/new",
    ["node:manage", "region:manage", "location:manage"],
    <AdminNodeCreatePage />,
  ),
  adminRoute("/admin/nodes/:id", "node:read", <AdminNodeDetailsPage />),
];
