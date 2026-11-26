import type { RouteObject } from "react-router-dom";
import { Navigate } from "react-router-dom";
import { AdminDomainsPage } from "@/pages/admin/domains/AdminDomainsPage";
import { adminRoute } from "../../routeFactory";
import { AdminSettingsPage } from "@/pages/admin/settings/AdminSettingsPage";
import { AdminAuditPage } from "@/pages/admin/audit/AdminAuditPage";
import { AdminThemesPage } from "@/pages/admin/appearance/AdminThemesPage";
import { AdminArtworkPage } from "@/pages/admin/appearance/AdminArtworkPage";
import { AdminArtworkEditorPage } from "@/pages/admin/appearance/AdminArtworkEditorPage";
import { AdminPersonalizationPage } from "@/pages/admin/settings/personalization/AdminPersonalizationPage";
import { AdminBrandingPage } from "@/pages/admin/settings/personalization/AdminBrandingPage";
import {
  personalizationPath,
  brandingSettingsPath,
  themeSettingsPath,
} from "@/features/admin-settings/config/settingsNavigation";

export const systemRoutes: RouteObject[] = [
  adminRoute(
    "/admin/domains",
    ["settings:read", "node:read"],
    <AdminDomainsPage />,
  ),
  adminRoute(
    "/admin/themes",
    "settings:read",
    <Navigate to={themeSettingsPath} replace />,
  ),
  adminRoute(
    personalizationPath,
    "settings:read",
    <AdminPersonalizationPage />,
  ),
  adminRoute(brandingSettingsPath, "settings:read", <AdminBrandingPage />),
  adminRoute(themeSettingsPath, "settings:read", <AdminThemesPage />),
  adminRoute("/admin/artwork", "settings:read", <AdminArtworkPage />),
  adminRoute(
    "/admin/artwork/new",
    ["settings:read", "settings:manage"],
    <AdminArtworkEditorPage />,
  ),
  adminRoute(
    "/admin/artwork/:id/edit",
    ["settings:read", "settings:manage"],
    <AdminArtworkEditorPage />,
  ),
  adminRoute("/admin/settings", "settings:read", <AdminSettingsPage />),
  adminRoute("/admin/audit", "audit:read", <AdminAuditPage />),
];
