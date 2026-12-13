import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { panelUpdatesApi } from "../api/panelUpdates.api";
export function usePanelInstaller() {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  return useQuery({
    queryKey: ["panel-update-installer", user?.id, session],
    enabled: !!user?.permissions?.includes("settings:read"),
    queryFn: ({ signal }) => panelUpdatesApi.installer(signal),
    refetchInterval: 5000,
    retry: false,
  });
}
