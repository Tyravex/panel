import { useAuthStore } from "@/shared/session/model/auth.store";
import { LocationsManagement } from "@/features/locations/components/LocationsManagement";
import { regionsApi } from "@/features/regions/api/regionsApi";

export function AdminLocationsPage() {
  const permissions = useAuthStore((state) => state.user?.permissions);
  return (
    <LocationsManagement
      permissions={permissions}
      loadRegions={regionsApi.list}
    />
  );
}
