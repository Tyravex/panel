import { AdminSetupOnboardingPage } from "@/pages/admin/setup/AdminSetupOnboardingPage";
import { AdminPanelResetPage } from "@/pages/admin/settings/system/AdminPanelResetPage";
import { panelResetPath } from "@/features/admin-settings/reset/ResetEntry";
import type { RouteObject } from "react-router-dom";
import { AdminPanelUpdatesPage } from "@/pages/admin/settings/system/AdminPanelUpdatesPage";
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
import { AdminConfigurationPage } from "@/pages/admin/settings/system/AdminConfigurationPage";
import { AdminSystemPage } from "@/pages/admin/settings/system/AdminSystemPage";
import { AdminDefaultRolePage } from "@/pages/admin/settings/users/AdminDefaultRolePage";
import { AdminConfigurationEditorPage } from "@/pages/admin/settings/system/AdminConfigurationEditorPage";
import { AdminEggUpdatesPage } from "@/pages/admin/settings/eggs/AdminEggUpdatesPage";
import { CONFIGURATION_PERMISSIONS } from "@shared/types";
import {
  configurationEditPath,
  securityViews,
} from "@/features/admin-settings/system/config/configurationViews";
import {
  personalizationPath,
  brandingSettingsPath,
  themeSettingsPath,
  defaultRoleSettingsPath,
  eggUpdateSettingsPath,
  ADMIN_SETTINGS_READ_PERMISSIONS,
} from "@/features/admin-settings/config/settingsNavigation";

export const systemRoutes: RouteObject[] = [
  adminRoute(panelResetPath, "system:manage", <AdminPanelResetPage />),
  adminRoute(
    "/admin/setup/onboarding",
    "settings:read",
    <AdminSetupOnboardingPage />,
  ),
  adminRoute(
    "/admin/settings/system/updates",
    "settings:read",
    <AdminPanelUpdatesPage />,
  ),
  ...(
    [
      "maintenance",
      "mail",
      "backups",
      "alerts",
      "operations",
      "resources",
    ] as const
  ).map((section) =>
    adminRoute(
      configurationEditPath(section),
      CONFIGURATION_PERMISSIONS[section].read,
      <AdminConfigurationEditorPage section={section} />,
    ),
  ),
  ...securityViews.map((view) =>
    adminRoute(
      configurationEditPath("security", view),
      "security:read",
      <AdminConfigurationEditorPage section="security" view={view} />,
    ),
  ),
  adminRoute(eggUpdateSettingsPath, "settings:read", <AdminEggUpdatesPage />),
  ...(["operations", "resources"] as const).map((section) =>
    adminRoute(
      `/admin/settings/system/${section}`,
      "system:read",
      <AdminConfigurationPage section={section} />,
    ),
  ),
  adminRoute("/admin/settings/system", "system:read", <AdminSystemPage />),
  adminRoute(
    "/admin/settings/system/diagnostics",
    "system:read",
    <AdminSystemPage diagnostics />,
  ),
  adminRoute(
    "/admin/settings/maintenance",
    "maintenance:read",
    <AdminConfigurationPage section="maintenance" />,
  ),
  adminRoute(
    "/admin/settings/security",
    "security:read",
    <AdminConfigurationPage section="security" />,
  ),
  adminRoute(
    "/admin/settings/alerts",
    "system:read",
    <AdminConfigurationPage section="alerts" />,
  ),
  adminRoute(
    "/admin/settings/system/mail",
    "mail:read",
    <AdminConfigurationPage section="mail" />,
  ),
  adminRoute(
    "/admin/settings/system/backups",
    "backup:read",
    <AdminConfigurationPage section="backups" />,
  ),
  adminRoute("/admin/domains", "domain:read", <AdminDomainsPage />),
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
  adminRoute(
    defaultRoleSettingsPath,
    "settings:read",
    <AdminDefaultRolePage />,
  ),
  adminRoute(
    "/admin/settings",
    ADMIN_SETTINGS_READ_PERMISSIONS,
    <AdminSettingsPage />,
    "any",
  ),
  adminRoute("/admin/audit", "audit:read", <AdminAuditPage />),
];
