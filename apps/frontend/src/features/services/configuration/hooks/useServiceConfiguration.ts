import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { serviceConfigurationApi } from "../api/serviceConfigurationApi";

export const useServiceConfiguration = (id?: string, scope?: "software") => {
  const userId = useAuthStore((state) => state.user?.id);
  const queryKey = [
    "owner-service-configuration",
    userId,
    id,
    scope ?? "settings",
  ] as const;
  const query = useQuery({
    queryKey,
    enabled: userId !== undefined && !!id,
    queryFn: ({ signal }) => serviceConfigurationApi.get(id!, signal, scope),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return { ...query, queryKey };
};
