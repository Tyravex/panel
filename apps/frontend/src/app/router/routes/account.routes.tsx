import { lazy } from "react";
const ServiceScheduleHistoryPage = lazy(() =>
  import("@/pages/services/ServiceScheduleHistoryPage").then((module) => ({
    default: module.ServiceScheduleHistoryPage,
  })),
);
const ServicePageFrame = lazy(() =>
  import("@/pages/services/ServicePageFrame").then((module) => ({
    default: module.ServicePageFrame,
  })),
);
const ServiceMembersPage = lazy(() =>
  import("@/pages/services/ServiceMembersPage").then((module) => ({
    default: module.ServiceMembersPage,
  })),
);
const ServiceDatabasesPage = lazy(() =>
  import("@/pages/services/ServiceDatabasesPage").then((module) => ({
    default: module.ServiceDatabasesPage,
  })),
);
const ServiceOperationsPage = lazy(() =>
  import("@/pages/services/ServiceOperationsPage").then((module) => ({
    default: module.ServiceOperationsPage,
  })),
);
const ServiceSftpPage = lazy(() =>
  import("@/pages/services/ServiceSftpPage").then((module) => ({
    default: module.ServiceSftpPage,
  })),
);
const ServiceSoftwarePage = lazy(() =>
  import("@/pages/services/ServiceSoftwarePage").then((module) => ({
    default: module.ServiceSoftwarePage,
  })),
);
const ServiceSoftwareChangePage = lazy(() =>
  import("@/pages/services/ServiceSoftwareChangePage").then((module) => ({
    default: module.ServiceSoftwareChangePage,
  })),
);
const ServiceDomainsPage = lazy(() =>
  import("@/pages/services/ServiceDomainsPage").then((module) => ({
    default: module.ServiceDomainsPage,
  })),
);
const ServiceFileEditorPage = lazy(() =>
  import("@/pages/services/ServiceFileEditorPage").then((module) => ({
    default: module.ServiceFileEditorPage,
  })),
);
const ServiceEnvironmentPage = lazy(() =>
  import("@/pages/services/ServiceEnvironmentPage").then((module) => ({
    default: module.ServiceEnvironmentPage,
  })),
);
import { Navigate, type RouteObject } from "react-router-dom";
const ServiceConfigurationPage = lazy(() =>
  import("@/pages/services/ServiceConfigurationPage").then((module) => ({
    default: module.ServiceConfigurationPage,
  })),
);
const DashboardPage = lazy(() =>
  import("@/pages/dashboard/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  })),
);
const ServiceGroupsPage = lazy(() =>
  import("@/pages/services/ServiceGroupsPage").then((module) => ({
    default: module.ServiceGroupsPage,
  })),
);
const ProfilePage = lazy(() =>
  import("@/pages/profile/ProfilePage").then((module) => ({
    default: module.ProfilePage,
  })),
);
const AccountSessionsPage = lazy(() =>
  import("@/pages/profile/AccountSessionsPage").then((module) => ({
    default: module.AccountSessionsPage,
  })),
);
const AccountCredentialsPage = lazy(() =>
  import("@/pages/profile/AccountCredentialsPage").then((module) => ({
    default: module.AccountCredentialsPage,
  })),
);
const AccountActivityPage = lazy(() =>
  import("@/pages/profile/AccountActivityPage").then((module) => ({
    default: module.AccountActivityPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/pages/settings").then((module) => ({
    default: module.SettingsPage,
  })),
);
const ServiceDetailsPage = lazy(() =>
  import("@/pages/dashboard/ServiceDetailsPage").then((module) => ({
    default: module.ServiceDetailsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("@/pages/notifications/NotificationsPage").then((module) => ({
    default: module.NotificationsPage,
  })),
);
import { ServiceRouteAccess } from "@/features/services/access/ServiceRouteAccess";
import type { ServiceSection } from "@/features/services/workspace/service-workspace.types";

const routes: RouteObject[] = [
  {
    path: "/services/:id/databases/:databaseId",
    element: (
      <ServicePageFrame section="databases">
        <ServiceDatabasesPage />
      </ServicePageFrame>
    ),
  },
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
