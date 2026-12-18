import { useQuery } from "@tanstack/react-query";
import type { SystemOperationHistoryQuery } from "@shared/types";
import { systemOperationsApi } from "../api/systemOperations.api";

export const SYSTEM_OPERATIONS_HISTORY_KEY = "system-operations-history";
export function useOperationHistory(
  query: SystemOperationHistoryQuery,
  sessionKey: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [
      SYSTEM_OPERATIONS_HISTORY_KEY,
      sessionKey,
      query.kind,
      query.status,
      query.page,
    ],
    queryFn: ({ signal }) => systemOperationsApi.history(query, signal),
    enabled,
    retry: false,
    gcTime: 0,
    staleTime: 5000,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
  });
}
