import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AppRoutes } from "./AppRoutes";
import { UnsavedChangesProvider } from "@/app/providers/UnsavedChangesProvider";
import { RouteErrorPage } from "./RouteErrorPage";

const router = createBrowserRouter([
  {
    path: "*",
    errorElement: <RouteErrorPage />,
    element: (
      <UnsavedChangesProvider>
        <AppRoutes />
      </UnsavedChangesProvider>
    ),
  },
]);

export const AppRouter = () => <RouterProvider router={router} />;
