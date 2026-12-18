import { Navigate, useLocation } from "react-router-dom";
import { AdminSettingsLayout } from "./components/AdminSettingsLayout";
import {
  readSettingsTab,
  settingsTabPath,
  eggUpdateSettingsPath,
} from "./config/settingsNavigation";
import { SettingsOverview } from "./overview/SettingsOverview";
export function AdminSettingsContent({
  permissions,
}: {
  permissions: readonly string[];
}) {
  const location = useLocation();
  const activeTab = readSettingsTab(location.search);
  if (new URLSearchParams(location.search).get("tab") === "eggs")
    return <Navigate to={eggUpdateSettingsPath} replace />;
  if (activeTab !== "overview")
    return <Navigate to={settingsTabPath(activeTab)} replace />;
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="overview">
      <SettingsOverview permissions={permissions} />
    </AdminSettingsLayout>
  );
}
