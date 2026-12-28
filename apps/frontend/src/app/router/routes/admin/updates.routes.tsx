import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
const AdminPanelUpdatesPage = lazy(() =>
  import("@/pages/admin/updates/AdminPanelUpdatesPage").then((module) => ({
    default: module.AdminPanelUpdatesPage,
  })),
);
import { LegacyPanelUpdatesRedirect } from "@/features/admin-updates/LegacyPanelUpdatesRedirect";
import {
  updateViews,
  updateViewPath,
} from "@/features/admin-updates/config/navigation";
import { adminRoute } from "../../routeFactory";
import { agentUpdatesPath } from "@/features/nodes/agent/updates/config/navigation";
const AdminAgentUpdatesPage = lazy(() =>
  import("@/pages/admin/updates/AdminAgentUpdatesPage").then((module) => ({
    default: module.AdminAgentUpdatesPage,
  })),
);

export const updatesRoutes: RouteObject[] = [
  adminRoute(agentUpdatesPath, "node:read", <AdminAgentUpdatesPage />),
  adminRoute(`${agentUpdatesPath}/:id`, "node:read", <AdminAgentUpdatesPage />),
  adminRoute(
    "/admin/settings/system/updates",
    "settings:read",
    <LegacyPanelUpdatesRedirect />,
  ),
  ...updateViews.map((view) =>
    adminRoute(
      updateViewPath(view),
      "settings:read",
      <AdminPanelUpdatesPage view={view} />,
    ),
  ),
];
