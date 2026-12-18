import { useQuery } from "@tanstack/react-query";
import { systemOperationsApi } from "../api/systemOperations.api";
import type { OperationsView } from "../model/operationFilters";

export function useOperationReadiness(
  sessionKey: string,
  permissions: readonly string[],
  view: OperationsView,
) {
  const backups = useQuery({
    queryKey: ["system-backups", sessionKey],
    queryFn: ({ signal }) => systemOperationsApi.backups(signal),
    enabled: permissions.includes("backup:read") && view !== "mail",
    retry: false,
    gcTime: 0,
    staleTime: 5000,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
  });
  const mail = useQuery({
    queryKey: ["system-mail", sessionKey],
    queryFn: ({ signal }) => systemOperationsApi.mail(signal),
    enabled: permissions.includes("mail:read") && view !== "backups",
    retry: false,
    gcTime: 0,
    staleTime: 5000,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
  });
  return { backups, mail };
}
