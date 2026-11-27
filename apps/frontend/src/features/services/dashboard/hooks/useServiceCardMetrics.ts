import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { ServiceSummary } from "@shared/types";
import { useAuthStore } from "@/app/store/auth.store";
import { serviceDashboardApi } from "../api/serviceDashboard.api";
import { metricsExpiry } from "../lib/metricsExpiry";

export function useServiceCardMetrics(
  services: readonly ServiceSummary[],
  ownerId?: number,
) {
  const session = useAuthStore((state) => state.sessionVersion);
  const ids = services
    .filter((service) => service.installStatus === "INSTALLED")
    .map((service) => service.id)
    .sort();
  const query = useQuery({
    queryKey: ["service-card-metrics", ownerId, session, ids.join(",")],
    queryFn: ({ signal }) => serviceDashboardApi.metrics(ids, signal),
    enabled: !!ownerId && ids.length > 0,
    staleTime: 15000,
    gcTime: 0,
    retry: false,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
  });
  const [expiredReading, setExpiredReading] = useState<number | null>(null);
  useEffect(() => {
    if (!query.dataUpdatedAt) return;
    const reading = query.dataUpdatedAt;
    const timer = window.setTimeout(
      () => setExpiredReading(reading),
      Math.max(0, metricsExpiry(reading, query.data) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [query.data, query.dataUpdatedAt]);
  return { ...query, expired: expiredReading === query.dataUpdatedAt };
}
