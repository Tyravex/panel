import { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "../../routeFactory";
const AdminEggsPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggsPage").then((module) => ({
    default: module.AdminEggsPage,
  })),
);
const AdminEggImportPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggImportPage").then((module) => ({
    default: module.AdminEggImportPage,
  })),
);
const AdminEggDetailsPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggDetailsPage").then((module) => ({
    default: module.AdminEggDetailsPage,
  })),
);
const AdminEggEditPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggEditPage").then((module) => ({
    default: module.AdminEggEditPage,
  })),
);
const AdminEggRepositoriesPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggRepositoriesPage").then((module) => ({
    default: module.AdminEggRepositoriesPage,
  })),
);
const AdminEggRepositoryCreatePage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggRepositoryCreatePage").then((module) => ({
    default: module.AdminEggRepositoryCreatePage,
  })),
);
const AdminEggRepositoryDetailsPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggRepositoryDetailsPage").then((module) => ({
    default: module.AdminEggRepositoryDetailsPage,
  })),
);
const AdminEggRepositoryEditPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggRepositoryEditPage").then((module) => ({
    default: module.AdminEggRepositoryEditPage,
  })),
);
const AdminEggTagsPage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggTagsPage").then((module) => ({
    default: module.AdminEggTagsPage,
  })),
);
const AdminEggMarketplacePage = lazy(() =>
  import("@/pages/admin/eggs/AdminEggMarketplacePage").then((module) => ({
    default: module.AdminEggMarketplacePage,
  })),
);

export const eggsRoutes: RouteObject[] = [
  adminRoute("/admin/eggs", "egg:read", <AdminEggsPage />),
  adminRoute(
    "/admin/eggs/marketplace",
    ["egg:read", "egg-repository:sync"],
    <AdminEggMarketplacePage />,
  ),
  adminRoute(
    "/admin/eggs/import",
    ["egg:read", "egg:import"],
    <AdminEggImportPage />,
  ),
  adminRoute("/admin/eggs/tags", "egg:read", <AdminEggTagsPage />),
  adminRoute("/admin/eggs/:id", "egg:read", <AdminEggDetailsPage />),
  adminRoute(
    "/admin/eggs/:id/edit",
    ["egg:read", "egg:manage"],
    <AdminEggEditPage />,
  ),
  adminRoute(
    "/admin/eggs/repositories",
    "egg:read",
    <AdminEggRepositoriesPage />,
  ),
  adminRoute(
    "/admin/eggs/repositories/new",
    ["egg:read", "egg-repository:manage"],
    <AdminEggRepositoryCreatePage />,
  ),
  adminRoute(
    "/admin/eggs/repositories/:id",
    "egg:read",
    <AdminEggRepositoryDetailsPage />,
  ),
  adminRoute(
    "/admin/eggs/repositories/:id/edit",
    ["egg:read", "egg-repository:manage"],
    <AdminEggRepositoryEditPage />,
  ),
];
