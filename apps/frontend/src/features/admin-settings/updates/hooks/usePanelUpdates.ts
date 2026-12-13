import { useQuery } from "@tanstack/react-query";
import { panelUpdatesApi } from "../api/panelUpdates.api";

export function usePanelReleases(
  userId: number | undefined,
  session: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["panel-releases", userId, session],
    enabled,
    queryFn: ({ signal }) => panelUpdatesApi.status(signal),
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data?.checking ? 2000 : 60_000),
  });
}
export function usePanelUpdateHistory(sessionKey: string, page: number) {
  return useQuery({
    queryKey: ["panel-update-history", sessionKey, page],
    queryFn: ({ signal }) => panelUpdatesApi.history(page, signal),
    retry: false,
    gcTime: 0,
  });
}
