import { AdminSetupOnboardingPage } from "@/pages/admin/setup/AdminSetupOnboardingPage";
import { AdminPanelResetPage } from "@/pages/admin/settings/system/AdminPanelResetPage";
import { panelResetPath } from "@/features/admin-settings/reset/ResetEntry";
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
import { AdminConfigurationPage } from "@/pages/admin/settings/system/AdminConfigurationPage";
import { AdminSystemPage } from "@/pages/admin/settings/system/AdminSystemPage";
import { AdminDefaultRolePage } from "@/pages/admin/settings/users/AdminDefaultRolePage";
import { AdminConfigurationEditorPage } from "@/pages/admin/settings/system/AdminConfigurationEditorPage";
import { AdminEggCatalogSettingsPage } from "@/pages/admin/eggs/AdminEggCatalogSettingsPage";
import { AdminAccountsPage } from "@/pages/admin/settings/accounts/AdminAccountsPage";
import { AdminLoginMethodsPage } from "@/pages/admin/settings/accounts/AdminLoginMethodsPage";
import { AdminBackupSettingsPage } from "@/pages/admin/settings/backups/AdminBackupSettingsPage";
import { AdminDiagnosticsPage } from "@/pages/admin/diagnostics/AdminDiagnosticsPage";
import { AdminSystemOperationsPage } from "@/pages/admin/operations/AdminSystemOperationsPage";
import {
  CONFIGURATION_PERMISSIONS,
  ADMIN_NOTIFICATION_PERMISSIONS,
} from "@shared/types";
import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { SettingsPage } from "@/pages/settings";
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
  eggUpdateSettingsEditPath,
  diagnosticsSettingsPath,
  systemOperationsPath,
  usersSettingsPath,
  ADMIN_SETTINGS_READ_PERMISSIONS,
} from "@/features/admin-settings/config/settingsNavigation";

export const systemRoutes: RouteObject[] = [
  adminRoute(
    "/admin/settings/accounts/login-methods",
    "security:read",
    <AdminLoginMethodsPage />,
  ),
  adminRoute(
    "/admin/account/notifications",
    ADMIN_NOTIFICATION_PERMISSIONS,
    <SettingsPage section="notifications" />,
    "any",
  ),
  adminRoute(
    "/admin/notifications",
    ADMIN_NOTIFICATION_PERMISSIONS,
    <NotificationsPage />,
    "any",
  ),
  adminRoute(panelResetPath, "system:manage", <AdminPanelResetPage />),
  adminRoute(
    "/admin/setup/onboarding",
    "settings:read",
    <AdminSetupOnboardingPage />,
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
  adminRoute(
    eggUpdateSettingsPath,
    "settings:read",
    <AdminEggCatalogSettingsPage />,
  ),
  adminRoute(
    eggUpdateSettingsEditPath,
    "settings:read",
    <AdminEggCatalogSettingsPage editing />,
  ),
  adminRoute(
    "/admin/settings/eggs/automatic-updates",
    "settings:read",
    <Navigate to={eggUpdateSettingsEditPath} replace />,
  ),
  adminRoute(
    usersSettingsPath,
    ["settings:read", "security:read"],
    <AdminAccountsPage />,
    "any",
  ),
  adminRoute(
    "/admin/settings/backups",
    ["backup:read", "system:read"],
    <AdminBackupSettingsPage />,
    "any",
  ),
  adminRoute(diagnosticsSettingsPath, "system:read", <AdminDiagnosticsPage />),
  adminRoute(
    systemOperationsPath,
    ["system:read", "backup:read", "mail:read"],
    <AdminSystemOperationsPage />,
    "any",
  ),
  adminRoute(
    "/admin/settings/system/operations",
    "system:read",
    <Navigate to="/admin/settings/backups" replace />,
  ),
  adminRoute(
    "/admin/settings/system/backups/edit",
    "backup:read",
    <Navigate to="/admin/settings/backups/edit" replace />,
  ),
  adminRoute(
    "/admin/settings/system/operations/edit",
    "system:read",
    <Navigate to="/admin/settings/backups/retention/edit" replace />,
  ),
  adminRoute(
    "/admin/settings/system/resources",
    "system:read",
    <AdminConfigurationPage section="resources" />,
  ),
  adminRoute(
    "/admin/settings/system",
    ["system:read", "mail:read"],
    <AdminSystemPage />,
    "any",
  ),
  adminRoute(
    "/admin/settings/system/diagnostics",
    "system:read",
    <Navigate to={diagnosticsSettingsPath} replace />,
  ),
  adminRoute(
    "/admin/settings/maintenance",
    "maintenance:read",
    <AdminConfigurationPage section="maintenance" />,
  ),
  adminRoute(
    "/admin/settings/security",
    "security:read",
    <Navigate to={usersSettingsPath} replace />,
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
    <Navigate to="/admin/settings/backups" replace />,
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
