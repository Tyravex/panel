import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { ServiceInstallCatalog } from "@shared/types";
import { readinessPollInterval } from "../lib/readinessPolling";

export const useOwnerInstallationReadiness = (serviceId: string) => {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ["service-installation-readiness", userId, serviceId],
    enabled: userId !== undefined && !!serviceId.trim(),
    queryFn: async ({ signal }) =>
      (
        await api.get<{
          ready: boolean;
          blockers: string[];
          missingVariables: string[];
          canKill?: boolean;
          startReady?: boolean;
          startBlockers?: string[];
          catalog?: ServiceInstallCatalog | null;
        }>(
          `/services/${encodeURIComponent(serviceId)}/installation-readiness`,
          { signal },
        )
      ).data,
    refetchInterval: (query) =>
      readinessPollInterval(query.state.data, query.state.error),
    staleTime: 5000,
    refetchIntervalInBackground: false,
    retry: false,
  });
};
