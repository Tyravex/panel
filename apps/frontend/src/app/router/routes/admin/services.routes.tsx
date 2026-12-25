import { lazy } from "react";
const AdminServiceFilesPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceFilesPage").then((module) => ({
    default: module.AdminServiceFilesPage,
  })),
);
const AdminDatabaseHostsPage = lazy(() =>
  import("@/pages/admin/databases/AdminDatabaseHostsPage").then((module) => ({
    default: module.AdminDatabaseHostsPage,
  })),
);
const AdminDatabaseHostCreatePage = lazy(() =>
  import("@/pages/admin/databases/AdminDatabaseHostCreatePage").then(
    (module) => ({ default: module.AdminDatabaseHostCreatePage }),
  ),
);
const AdminDatabaseHostEditPage = lazy(() =>
  import("@/pages/admin/databases/AdminDatabaseHostEditPage").then(
    (module) => ({ default: module.AdminDatabaseHostEditPage }),
  ),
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
const ServiceDomainsPage = lazy(() =>
  import("@/pages/services/ServiceDomainsPage").then((module) => ({
    default: module.ServiceDomainsPage,
  })),
);
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminServicesPage = lazy(() =>
  import("@/pages/admin/services/AdminServicesPage").then((module) => ({
    default: module.AdminServicesPage,
  })),
);
const AdminServiceCreatePage = lazy(() =>
  import("@/pages/admin/services/AdminServiceCreatePage").then((module) => ({
    default: module.AdminServiceCreatePage,
  })),
);
const AdminServiceDetailsPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceDetailsPage").then((module) => ({
    default: module.AdminServiceDetailsPage,
  })),
);
const AdminServiceEditPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceEditPage").then((module) => ({
    default: module.AdminServiceEditPage,
  })),
);
const AdminServiceOwnerPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceOwnerPage").then((module) => ({
    default: module.AdminServiceOwnerPage,
  })),
);
const AdminServiceInstallationPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceInstallationPage").then(
    (module) => ({ default: module.AdminServiceInstallationPage }),
  ),
);
const AdminServiceEnvironmentPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceEnvironmentPage").then(
    (module) => ({ default: module.AdminServiceEnvironmentPage }),
  ),
);
const AdminServiceMinecraftPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceMinecraftPage").then((module) => ({
    default: module.AdminServiceMinecraftPage,
  })),
);
const AdminMinecraftToolsPage = lazy(() =>
  import("@/pages/admin/services/AdminMinecraftToolsPage").then((module) => ({
    default: module.AdminMinecraftToolsPage,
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
const AdminServiceTransfersPage = lazy(() =>
  import("@/pages/admin/services/AdminServiceTransfersPage").then((module) => ({
    default: module.AdminServiceTransfersPage,
  })),
);

export const servicesRoutes: RouteObject[] = [
  adminRoute(
    "/admin/database-hosts/new",
    "service:manage:any",
    <AdminDatabaseHostCreatePage />,
  ),
  adminRoute(
    "/admin/database-hosts/:id/edit",
    "service:manage:any",
    <AdminDatabaseHostEditPage />,
  ),
  adminRoute(
    "/admin/services/:id/databases/:databaseId",
    "service:manage:any",
    <ServiceDatabasesPage admin />,
  ),
  adminRoute(
    "/admin/services/:id/transfers",
    ["service:read:any", "service:migrate:any"],
    <AdminServiceTransfersPage />,
  ),
  adminRoute(
    "/admin/database-hosts",
    "service:manage:any",
    <AdminDatabaseHostsPage />,
  ),
  adminRoute(
    "/admin/services/:id/databases",
    "service:manage:any",
    <ServiceDatabasesPage admin />,
  ),
  adminRoute(
    "/admin/services/:id/operations",
    "service:read:any",
    <ServiceOperationsPage admin />,
  ),
  adminRoute(
    "/admin/services/:id/sftp",
    "service:manage:any",
    <ServiceSftpPage admin />,
  ),
  adminRoute(
    "/admin/services/:id/minecraft-tools",
    "service:read:any",
    <AdminMinecraftToolsPage />,
  ),
  adminRoute(
    "/admin/services/:id/software",
    "service:read:any",
    <ServiceSoftwarePage admin />,
  ),
  adminRoute(
    "/admin/services/:id/software/change",
    ["service:read:any", "service:software:manage:any"],
    <ServiceSoftwareChangePage admin />,
  ),
  adminRoute(
    "/admin/services/:id/domains",
    ["service:read:any", "domain:read"],
    <ServiceDomainsPage admin />,
  ),
  adminRoute(
    "/admin/services/:id/minecraft",
    ["service:read:any", "service:manage:any"],
    <AdminServiceMinecraftPage />,
  ),
  adminRoute(
    "/admin/services/:id/files",
    "service:read:any",
    <AdminServiceFilesPage />,
  ),
  adminRoute("/admin/services", "service:read:any", <AdminServicesPage />),
  adminRoute(
    "/admin/services/new",
    ["service:read:any", "service:create"],
    <AdminServiceCreatePage />,
  ),
  adminRoute(
    "/admin/services/:id",
    "service:read:any",
    <AdminServiceDetailsPage />,
  ),
  adminRoute(
    "/admin/services/:id/edit",
    ["service:read:any", "service:manage:any"],
    <AdminServiceEditPage />,
  ),
  adminRoute(
    "/admin/services/:id/owner",
    ["service:read:any", "service:transfer:any", "user:read"],
    <AdminServiceOwnerPage />,
  ),
  adminRoute(
    "/admin/services/:id/installation",
    "service:read:any",
    <AdminServiceInstallationPage />,
  ),
  adminRoute(
    "/admin/services/:id/environment",
    ["service:read:any", "service:manage:any"],
    <AdminServiceEnvironmentPage />,
  ),
];
