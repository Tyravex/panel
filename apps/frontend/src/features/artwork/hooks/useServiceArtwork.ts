import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import type { ServiceArtwork } from "../artwork.api";
import { useServicePermission } from "@/entities/service/model/ServiceAccessContext";

export function useServiceArtwork(serviceId: string, admin = false) {
  const allowed = useServicePermission("service:appearance:view");
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  return useQuery({
    queryKey: ["service-artwork", userId, session, serviceId, admin],
    queryFn: async ({ signal }) =>
      (
        await api.get<ServiceArtwork>(
          `${admin ? "/admin" : ""}/services/${encodeURIComponent(serviceId)}/artwork`,
          { signal },
        )
      ).data,
    enabled: !!userId && !!serviceId && (admin || allowed),
    staleTime: 30000,
  });
}
