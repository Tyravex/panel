import { useAuthStore } from "@/shared/session/model/auth.store";
import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { ServiceRuntimeLogs } from "@shared/types";
import { workspaceCommand } from "@/entities/service/api/workspace.api";
import { runtimePollInterval } from "../lib/runtimePolling";

export function useServiceLogs(id: string, enabled: boolean) {
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const key = `${userId}:${id}:${sessionVersion}`;
  const polling = useRef({ key, failures: 0 });
  return useQuery({
    queryKey: ["service-logs", id, userId, sessionVersion],
    queryFn: async ({ signal }) => {
      if (polling.current.key !== key) polling.current = { key, failures: 0 };
      const attempt = polling.current;
      try {
        const result = await workspaceCommand<ServiceRuntimeLogs>(
          id,
          "runtime.logs",
          {},
          signal,
        );
        if (!signal.aborted) attempt.failures = 0;
        return result;
      } catch (error) {
        if (!signal.aborted) attempt.failures++;
        throw error;
      }
    },
    enabled: enabled && userId !== undefined,
    staleTime: 2000,
    retry: false,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      query.state.error
        ? runtimePollInterval(
            `${userId}:${id}`,
            undefined,
            polling.current.key === key
              ? Math.max(1, polling.current.failures)
              : 1,
            query.state.error,
          )
        : 5000,
  });
}
