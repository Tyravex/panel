import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { AvailableThemes } from "./theme";

export function useAvailableThemes(poll = false) {
  const userId = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const loading = useAuthStore((state) => state.isLoading);
  return useQuery({
    queryKey: ["themes", userId, session],
    queryFn: async ({ signal }) =>
      (await api.get<AvailableThemes>("/themes/available", { signal })).data,
    enabled: !!userId && !loading,
    staleTime: 60000,
    retry: (count, error) =>
      !(
        isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)
      ) && count < 2,
    refetchInterval: (query) =>
      poll && !!userId && !query.state.error ? 60000 : false,
  });
}
