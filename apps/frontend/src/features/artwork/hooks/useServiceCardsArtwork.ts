import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import type { ServiceArtwork } from "../artwork.api";
import { useServicePermission } from "@/entities/service/model/ServiceAccessContext";

export function useServiceCardsArtwork() {
  const allowed = useServicePermission("service:appearance:view");
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  return useQuery({
    queryKey: ["service-artwork", "cards", userId, session],
    queryFn: async ({ signal }) =>
      (
        await api.get<Record<string, ServiceArtwork>>("/artwork/services", {
          signal,
        })
      ).data,
    enabled: !!userId && allowed,
    staleTime: 30000,
  });
}
