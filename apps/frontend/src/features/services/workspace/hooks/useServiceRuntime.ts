import { useAuthStore } from "@/shared/session/model/auth.store";
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { workspaceCommand, type RuntimeStatus } from "@/entities/service/api/workspace.api";
import { runtimePollInterval } from "../lib/runtimePolling";

export function useServiceRuntime(id: string, enabled: boolean, admin = false) {
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const key = `${userId}:${id}${admin ? ":admin" : ""}`;
  const polling = useRef({ key, failures: 0 });
  return useQuery({
    queryKey: ["service-runtime", id, userId, sessionVersion, admin],
    queryFn: async ({ signal }) => {
      if (polling.current.key !== key) polling.current = { key, failures: 0 };
      const attempt = polling.current;
      try {
        const result = await workspaceCommand<RuntimeStatus>(
          id,
          "runtime.metrics",
          {},
          signal,
          admin,
        );
        if (!signal.aborted) attempt.failures = 0;
        return result;
      } catch (error) {
        if (!signal.aborted) attempt.failures++;
        throw error;
      }
    },
    enabled: enabled && userId !== undefined,
    refetchInterval: (query) =>
      runtimePollInterval(
        key,
        query.state.data?.running,
        polling.current.key === key ? polling.current.failures : 0,
        query.state.error,
      ),
    retry: false,
    staleTime: 5000,
    refetchIntervalInBackground: false,
  });
}
