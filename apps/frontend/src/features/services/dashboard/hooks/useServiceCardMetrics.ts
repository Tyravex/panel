import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ServiceSummary } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { serviceDashboardApi } from "../api/serviceDashboard.api";
import {
  mergeCardReadings,
  type ServiceCardReading,
} from "../lib/cardReadings";

export function useServiceCardMetrics(
  services: readonly ServiceSummary[],
  ownerId?: number,
) {
  const session = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const ids = services
    .filter((service) => service.installStatus === "INSTALLED")
    .map((service) => service.id)
    .sort();
  const queryKey = [
    "service-card-metrics",
    ownerId,
    session,
    ids.join(","),
  ] as const;
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const next = await serviceDashboardApi.metrics(ids, signal);
      return mergeCardReadings(
        client.getQueryData<ServiceCardReading[]>(queryKey) ?? [],
        next,
        Date.now(),
      );
    },
    enabled: !!ownerId && ids.length > 0,
    staleTime: 15000,
    gcTime: 0,
    retry: false,
    refetchInterval: (state) =>
      !state.state.error &&
      state.state.data?.some((reading) => reading.minecraft?.refreshing)
        ? 2000
        : 15000,
    refetchIntervalInBackground: false,
  });
  return {
    ...query,
    initialLoading: !!ownerId && ids.length > 0 && query.isPending,
  };
}
