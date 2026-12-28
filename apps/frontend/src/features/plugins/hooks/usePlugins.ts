import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { pluginsApi } from "../api/pluginsApi";

export const usePlugins = () => {
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const canRead = !!actor?.permissions.includes("plugin:read");
  const query = useQuery({
    queryKey: ["installed-plugins", actor?.id, session],
    queryFn: ({ signal }) => pluginsApi.list(signal),
    enabled: canRead,
    retry: false,
  });
  return {
    plugins: canRead ? (query.data ?? []) : [],
    loading: canRead && (query.isPending || query.isFetching),
    error: canRead && query.isError,
    refresh: () => {
      if (canRead) void query.refetch();
    },
  };
};
