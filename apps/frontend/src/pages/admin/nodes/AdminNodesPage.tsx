import { useAuthStore } from "@/shared/session/model/auth.store";
import { locationsApi } from "@/features/locations/api/locationsApi";
import { NodesManagement } from "@/features/nodes/components/NodesManagement";
import { regionsApi } from "@/features/regions/api/regionsApi";

export function AdminNodesPage() {
  const permissions = useAuthStore((state) => state.user?.permissions);
  return (
    <NodesManagement
      permissions={permissions}
      loadRegions={regionsApi.list}
      loadLocations={locationsApi.list}
    />
  );
}
