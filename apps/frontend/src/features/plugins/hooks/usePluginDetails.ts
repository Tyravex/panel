import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { pluginsApi } from "../api/pluginsApi";

export const usePluginDetails = (id: string | undefined) => {
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const canRead = !!actor?.permissions.includes("plugin:read");
  const query = useQuery({
    queryKey: ["installed-plugin", actor?.id, session, id],
    queryFn: ({ signal }) => pluginsApi.getById(id!, signal),
    enabled: !!id && canRead,
    retry: false,
  });
  const status = (query.error as { response?: { status?: number } } | null)
    ?.response?.status;
  return {
    plugin:
      canRead && !query.isError && query.data?.id === id ? query.data : null,
    loading: !!id && canRead && (query.isPending || query.isFetching),
    error:
      !id || status === 404
        ? ("not-found" as const)
        : query.isError
          ? ("request" as const)
          : null,
    refresh: () => {
      if (id && canRead) void query.refetch();
    },
  };
};
