import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
import { AdminNetworkPage } from "@/pages/admin/network/AdminNetworkPage";
import { AdminNetworkLandingPage } from "@/pages/admin/network/AdminNetworkLandingPage";
import {
  networkPath,
  networkViews,
  NETWORK_READ_PERMISSIONS,
} from "@/features/admin-network/config/networkNavigation";
import { AdminRegionsPage } from "@/pages/admin/regions/AdminRegionsPage";
import { AdminLocationsPage } from "@/pages/admin/locations/AdminLocationsPage";
import { AdminNodesPage } from "@/pages/admin/nodes/AdminNodesPage";
import { AdminNodeCreatePage } from "@/pages/admin/nodes/AdminNodeCreatePage";
import { AdminNodeDetailsPage } from "@/pages/admin/nodes/AdminNodeDetailsPage";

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
