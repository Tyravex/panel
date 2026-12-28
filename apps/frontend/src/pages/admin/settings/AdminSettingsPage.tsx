import { AdminSettingsContent } from "@/features/admin-settings/AdminSettingsContent";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  canReadSettingsTab,
  firstSettingsTab,
  readSettingsTab,
  settingsTabPath,
} from "@/features/admin-settings/config/settingsNavigation";

export const AdminSettingsPage = () => {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  const tab = readSettingsTab(useLocation().search),
    fallback = firstSettingsTab(permissions);
  if (!fallback) return <Navigate to="/admin" replace />;
  if (!canReadSettingsTab(tab, permissions))
    return <Navigate to={settingsTabPath(fallback)} replace />;
  return <AdminSettingsContent permissions={permissions} />;
};
