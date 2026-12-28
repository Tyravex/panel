import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { softwareApi } from "../api/softwareApi";
export function useServiceSoftware(
  id: string,
  enabled = true,
  admin = false,
  submitting = false,
) {
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  return useQuery({
    queryKey: ["service-software", id, userId, session, admin],
    queryFn: ({ signal }) => softwareApi.get(id, signal, admin),
    enabled: enabled && userId !== undefined,
    retry: false,
    staleTime: 15000,
    refetchInterval: (q) =>
      q.state.data?.active?.status === "EXECUTING" || submitting
        ? 3000
        : q.state.data?.agentReady === false ||
            q.state.data?.active?.status === "UNKNOWN"
          ? 15000
          : false,
    refetchIntervalInBackground: false,
  });
}
