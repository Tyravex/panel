import { lazy } from "react";
const AdminSetupOnboardingPage = lazy(() =>
  import("@/pages/admin/setup/AdminSetupOnboardingPage").then((module) => ({
    default: module.AdminSetupOnboardingPage,
  })),
);
const AdminPanelResetPage = lazy(() =>
  import("@/pages/admin/settings/system/AdminPanelResetPage").then(
    (module) => ({ default: module.AdminPanelResetPage }),
  ),
);
import { panelResetPath } from "@/features/admin-settings/reset/ResetEntry";
import type { RouteObject } from "react-router-dom";
import { Navigate } from "react-router-dom";
const AdminDomainsPage = lazy(() =>
  import("@/pages/admin/domains/AdminDomainsPage").then((module) => ({
    default: module.AdminDomainsPage,
  })),
);
import { adminRoute } from "../../routeFactory";
const AdminSettingsPage = lazy(() =>
  import("@/pages/admin/settings/AdminSettingsPage").then((module) => ({
    default: module.AdminSettingsPage,
  })),
);
const AdminAuditPage = lazy(() =>
  import("@/pages/admin/audit/AdminAuditPage").then((module) => ({
    default: module.AdminAuditPage,
  })),
);
const AdminThemesPage = lazy(() =>
  import("@/pages/admin/appearance/AdminThemesPage").then((module) => ({
    default: module.AdminThemesPage,
  })),
);
const AdminArtworkPage = lazy(() =>
  import("@/pages/admin/appearance/AdminArtworkPage").then((module) => ({
    default: module.AdminArtworkPage,
  })),
);
const AdminArtworkEditorPage = lazy(() =>
  import("@/pages/admin/appearance/AdminArtworkEditorPage").then((module) => ({
    default: module.AdminArtworkEditorPage,
  })),
);
const AdminPersonalizationPage = lazy(() =>
  import("@/pages/admin/settings/personalization/AdminPersonalizationPage").then(
    (module) => ({ default: module.AdminPersonalizationPage }),
  ),
);
const AdminBrandingPage = lazy(() =>
  import("@/pages/admin/settings/personalization/AdminBrandingPage").then(
    (module) => ({ default: module.AdminBrandingPage }),
  ),
);
const AdminConfigurationPage = lazy(() =>
  import("@/pages/admin/settings/system/AdminConfigurationPage").then(
    (module) => ({ default: module.AdminConfigurationPage }),
  ),
);
const AdminSystemPage = lazy(() =>
  import("@/pages/admin/settings/system/AdminSystemPage").then((module) => ({
    default: module.AdminSystemPage,
  })),
);
const AdminDefaultRolePage = lazy(() =>
  import("@/pages/admin/settings/users/AdminDefaultRolePage").then(
    (module) => ({ default: module.AdminDefaultRolePage }),
  ),
);
const AdminConfigurationEditorPage = lazy(() =>
  import("@/pages/admin/settings/system/AdminConfigurationEditorPage").then(
    (module) => ({ default: module.AdminConfigurationEditorPage }),
  ),
);
const AdminEggCatalogSettingsPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggCatalogSettingsPage").then((module) => ({
    default: module.AdminEggCatalogSettingsPage,
  })),
);
const AdminAccountsPage = lazy(() =>
  import("@/pages/admin/settings/accounts/AdminAccountsPage").then(
    (module) => ({ default: module.AdminAccountsPage }),
  ),
);
const AdminLoginMethodsPage = lazy(() =>
  import("@/pages/admin/settings/accounts/AdminLoginMethodsPage").then(
    (module) => ({ default: module.AdminLoginMethodsPage }),
  ),
);
const AdminBackupSettingsPage = lazy(() =>
  import("@/pages/admin/settings/backups/AdminBackupSettingsPage").then(
    (module) => ({ default: module.AdminBackupSettingsPage }),
  ),
);
const AdminDiagnosticsPage = lazy(() =>
  import("@/pages/admin/diagnostics/AdminDiagnosticsPage").then((module) => ({
    default: module.AdminDiagnosticsPage,
  })),
);
const AdminSystemOperationsPage = lazy(() =>
  import("@/pages/admin/operations/AdminSystemOperationsPage").then(
    (module) => ({ default: module.AdminSystemOperationsPage }),
  ),
);
import {
  CONFIGURATION_PERMISSIONS,
  ADMIN_NOTIFICATION_PERMISSIONS,
} from "@shared/types";
const NotificationsPage = lazy(() =>
  import("@/pages/notifications/NotificationsPage").then((module) => ({
    default: module.NotificationsPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/pages/settings").then((module) => ({
    default: module.SettingsPage,
  })),
);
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
