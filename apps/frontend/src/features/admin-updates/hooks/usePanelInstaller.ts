import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { PanelUpdateInstallation } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { panelUpdatesApi } from "../api/panelUpdates.api";
import {
  recalledDeployment,
  rememberDeployment,
} from "../model/deployment-storage";
import {
  isActiveInstallation,
  temporaryDisconnect,
} from "../model/deployment-state";
export function usePanelInstaller() {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const queryKey = ["panel-update-installer", user?.id, session];
  const query = useQuery({
    queryKey,
    enabled: !!user?.permissions?.includes("settings:read"),
    queryFn: ({ signal }) => panelUpdatesApi.installer(signal),
    initialData: () => {
      const row = recalledDeployment(user?.id);
      return row
        ? {
            executor: { available: false, reason: "EXECUTOR_OFFLINE" as const },
            operations: [row],
          }
        : undefined;
    },
    initialDataUpdatedAt: 0,
    refetchInterval: 3000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  useEffect(() => {
    const row = query.data?.operations.find(
      (item) => item.operation === "INSTALL",
    );
    if (row && !query.isError) rememberDeployment(user?.id, row);
  }, [query.data, query.isError, user?.id]);
  const track = (row: PanelUpdateInstallation) => {
    if (!row?.id) return;
    rememberDeployment(user?.id, row);
    client.setQueryData<Awaited<ReturnType<typeof panelUpdatesApi.installer>>>(
      queryKey,
      (old) => ({
        executor: old?.executor ?? {
          available: false,
          reason: "EXECUTOR_OFFLINE",
        },
        operations: [
          row,
          ...(old?.operations ?? []).filter((item) => item.id !== row.id),
        ],
      }),
    );
  };
  return {
    ...query,
    track,
    reconnecting:
      query.isError &&
      temporaryDisconnect(query.error) &&
      query.data?.operations.some(isActiveInstallation) === true,
  };
}
