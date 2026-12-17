import { ServiceScheduleHistoryPage } from "@/pages/services/ServiceScheduleHistoryPage";
import { ServicePageFrame } from "@/pages/services/ServicePageFrame";
import { ServiceMembersPage } from "@/pages/services/ServiceMembersPage";
import { ServiceDatabasesPage } from "@/pages/services/ServiceDatabasesPage";
import { ServiceOperationsPage } from "@/pages/services/ServiceOperationsPage";
import { ServiceSftpPage } from "@/pages/services/ServiceSftpPage";
import { ServiceSoftwarePage } from "@/pages/services/ServiceSoftwarePage";
import { ServiceSoftwareChangePage } from "@/pages/services/ServiceSoftwareChangePage";
import { ServiceDomainsPage } from "@/pages/services/ServiceDomainsPage";
import { ServiceFileEditorPage } from "@/pages/services/ServiceFileEditorPage";
import { ServiceEnvironmentPage } from "@/pages/services/ServiceEnvironmentPage";
import { Navigate, type RouteObject } from "react-router-dom";
import { ServiceConfigurationPage } from "@/pages/services/ServiceConfigurationPage";
import { DashboardPage } from "@/pages/dashboard/DashboardPage";
import { ServiceGroupsPage } from "@/pages/services/ServiceGroupsPage";
import { ProfilePage } from "@/pages/profile/ProfilePage";
import { AccountSessionsPage } from "@/pages/profile/AccountSessionsPage";
import { AccountCredentialsPage } from "@/pages/profile/AccountCredentialsPage";
import { AccountActivityPage } from "@/pages/profile/AccountActivityPage";
import { SettingsPage } from "@/pages/settings";
import { ServiceDetailsPage } from "@/pages/dashboard/ServiceDetailsPage";
import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { ServiceRouteAccess } from "@/features/services/access/ServiceRouteAccess";
import type { ServiceSection } from "@/features/services/workspace/service-workspace.types";

const routes: RouteObject[] = [
  {
    path: "/services/:id/members",
    element: (
      <ServicePageFrame section="members">
        <ServiceMembersPage />
      </ServicePageFrame>
    ),
  },
  {
    path: "/services/:id/databases",
    element: (
      <ServicePageFrame section="databases">
        <ServiceDatabasesPage />
      </ServicePageFrame>
    ),
  },
  {
    path: "/services/:id/operations",
    element: (
      <ServicePageFrame section="operations">
        <ServiceOperationsPage />
      </ServicePageFrame>
    ),
  },
  {
    path: "/services/:id/sftp",
    element: (
      <ServicePageFrame section="sftp">
        <ServiceSftpPage />
      </ServicePageFrame>
    ),
  },
  {
    path: "/services/:id/version",
    element: <ServiceSoftwarePage versionOnly />,
  },
  {
    path: "/services/:id/version/change",
    element: <ServiceSoftwareChangePage versionOnly />,
  },
  { path: "/services/:id/software", element: <ServiceSoftwarePage /> },
  {
    path: "/services/:id/software/change",
    element: <ServiceSoftwareChangePage />,
  },
  { path: "/services/:id/domains", element: <ServiceDomainsPage /> },
  { path: "/", element: <DashboardPage /> },
  { path: "/dashboard", element: <DashboardPage /> },
  { path: "/services/groups", element: <ServiceGroupsPage /> },
  { path: "/profile", element: <ProfilePage /> },
  { path: "/profile/sessions", element: <AccountSessionsPage /> },
  { path: "/profile/activity", element: <AccountActivityPage /> },
  { path: "/profile/api-keys", element: <AccountCredentialsPage kind="api" /> },
  { path: "/profile/ssh-keys", element: <AccountCredentialsPage kind="ssh" /> },
  { path: "/settings", element: <SettingsPage /> },
  {
    path: "/settings/preferences",
    element: <SettingsPage section="preferences" />,
  },
  {
    path: "/settings/notifications",
    element: <SettingsPage section="notifications" />,
  },
  {
    path: "/settings/appearance",
    element: <SettingsPage section="appearance" />,
  },
  { path: "/notifications", element: <NotificationsPage /> },
  {
    path: "/settings/egg-tags",
    element: <Navigate to="/settings/preferences" replace />,
  },
  { path: "/services/:id", element: <ServiceDetailsPage /> },
  { path: "/services/:id/files/edit", element: <ServiceFileEditorPage /> },
  {
    path: "/services/:id/schedules/history",
    element: <ServiceScheduleHistoryPage />,
  },
  { path: "/services/:id/environment", element: <ServiceEnvironmentPage /> },
  {
    path: "/services/:id/configuration",
    element: <ServiceConfigurationPage />,
  },
];

const sections: Record<string, ServiceSection> = {
  members: "members",
  databases: "databases",
  operations: "operations",
  sftp: "sftp",
  version: "software",
  software: "software",
  domains: "domains",
  files: "files",
  schedules: "schedules",
  environment: "environment",
  configuration: "settings",
};
export const accountRoutes: RouteObject[] = routes.map((route) => {
  if (!route.path?.startsWith("/services/:id")) return route;
  const suffix = route.path
    .slice("/services/:id".length)
    .split("/")
    .filter(Boolean);
  const section = sections[suffix[0]] ?? "overview";
  const change = suffix[1] === "change" && section === "software";
  return {
    ...route,
    element: (
      <ServiceRouteAccess
        section={section}
        permission={change ? "service:software:manage" : undefined}
      >
        {route.element}
      </ServiceRouteAccess>
    ),
  };
});
