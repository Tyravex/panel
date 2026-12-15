import type { RouteObject } from "react-router-dom";
import { AdminPanelUpdatesPage } from "@/pages/admin/updates/AdminPanelUpdatesPage";
import { LegacyPanelUpdatesRedirect } from "@/features/admin-updates/LegacyPanelUpdatesRedirect";
import {
  updateViews,
  updateViewPath,
} from "@/features/admin-updates/config/navigation";
import { adminRoute } from "../../routeFactory";

export const updatesRoutes: RouteObject[] = [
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
