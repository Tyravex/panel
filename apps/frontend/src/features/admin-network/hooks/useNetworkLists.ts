import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { networkAdministrationApi } from "../api/networkAdministrationApi";
import { canReadNodeNetwork } from "../config/networkNavigation";

export function useNetworkIdentity() {
  const user = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  return {
    user,
    session,
    allowed: canReadNodeNetwork(user?.permissions ?? []),
  };
}
export function useNetworkNodes(
  params: Record<string, string>,
  enabled = true,
) {
  const { user, session, allowed } = useNetworkIdentity();
  return useQuery({
    queryKey: ["admin-network", "nodes", user?.id, session, params],
    queryFn: ({ signal }) => networkAdministrationApi.nodes(params, signal),
    enabled: allowed && enabled,
    retry: false,
    staleTime: 10000,
    refetchOnWindowFocus: false,
  });
}
export function useNetworkPools(params: Record<string, string>) {
  const { user, session, allowed } = useNetworkIdentity();
  return useQuery({
    queryKey: ["admin-network", "pools", user?.id, session, params],
    queryFn: ({ signal }) => networkAdministrationApi.pools(params, signal),
    enabled: allowed,
    retry: false,
    staleTime: 10000,
    refetchOnWindowFocus: false,
  });
}
export function useNetworkFilters(extra: string[] = []) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(
    ["page", "search", "nodeId", ...extra].flatMap((key) =>
      params.get(key) ? [[key, params.get(key)!]] : [],
    ),
  );
  function change(key: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        return next;
      },
      { replace: true },
    );
  }
  return { values, change };
}
