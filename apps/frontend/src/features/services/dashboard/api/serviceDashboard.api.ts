import type {
  ServiceCardMetrics,
  ServiceDescriptionInput,
  ServiceDescriptionResult,
} from "@shared/types";
import { api } from "@/shared/api/client";

export const serviceDashboardApi = {
  async metrics(
    ids: readonly string[],
    signal?: AbortSignal,
  ): Promise<ServiceCardMetrics[]> {
    return (
      await api.post<ServiceCardMetrics[]>(
        "/services/dashboard/metrics",
        { ids },
        { signal, timeout: 10000 },
      )
    ).data;
  },
  async description(
    id: string,
    input: ServiceDescriptionInput,
    admin = false,
  ): Promise<ServiceDescriptionResult> {
    return (
      await api.patch<ServiceDescriptionResult>(
        `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/description`,
        input,
      )
    ).data;
  },
};
