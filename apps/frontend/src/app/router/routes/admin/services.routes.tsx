import { AdminServiceFilesPage } from "@/pages/admin/services/AdminServiceFilesPage";
import { AdminDatabaseHostsPage } from "@/pages/admin/databases/AdminDatabaseHostsPage";
import { ServiceDatabasesPage } from "@/pages/services/ServiceDatabasesPage";
import { ServiceOperationsPage } from "@/pages/services/ServiceOperationsPage";
import { ServiceSftpPage } from "@/pages/services/ServiceSftpPage";
import { ServiceDomainsPage } from "@/pages/services/ServiceDomainsPage";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
import { AdminServicesPage } from "@/pages/admin/services/AdminServicesPage";
import { AdminServiceCreatePage } from "@/pages/admin/services/AdminServiceCreatePage";
import { AdminServiceDetailsPage } from "@/pages/admin/services/AdminServiceDetailsPage";
import { AdminServiceEditPage } from "@/pages/admin/services/AdminServiceEditPage";
import { AdminServiceOwnerPage } from "@/pages/admin/services/AdminServiceOwnerPage";
import { AdminServiceInstallationPage } from "@/pages/admin/services/AdminServiceInstallationPage";
import { AdminServiceEnvironmentPage } from "@/pages/admin/services/AdminServiceEnvironmentPage";
import { AdminServiceMinecraftPage } from "@/pages/admin/services/AdminServiceMinecraftPage";
import { AdminMinecraftToolsPage } from "@/pages/admin/services/AdminMinecraftToolsPage";
import { ServiceSoftwarePage } from "@/pages/services/ServiceSoftwarePage";
import { ServiceSoftwareChangePage } from "@/pages/services/ServiceSoftwareChangePage";
import { AdminServiceTransfersPage } from "@/pages/admin/services/AdminServiceTransfersPage";

export const servicesRoutes: RouteObject[] = [
  adminRoute("/admin/services/:id/transfers", ["service:read:any", "service:migrate:any"], <AdminServiceTransfersPage />),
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
