import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { networkApi } from "../network.api";

export function useServiceNetwork(
  serviceId: string,
  admin = false,
  enabled = true,
) {
  const userId = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  return useQuery({
    queryKey: ["service-network", serviceId, admin, userId, session],
    queryFn: ({ signal }) => networkApi.service(serviceId, admin, signal),
    enabled,
    retry: false,
    staleTime: 5000,
    gcTime: 30000,
    refetchOnWindowFocus: false,
  });
}
