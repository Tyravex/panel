import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { nodesApi } from "../api/nodesApi";

export function useNodeServices(nodeId: string) {
  const user = useAuthStore((state) => state.user);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const [filter, setFilter] = useState({ search: "", status: "", page: 1 });
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(filter.search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [filter.search]);
  const canRead = !!user?.permissions?.includes("service:read:any");
  const params = {
    page: filter.page,
    ...(search ? { search } : {}),
    ...(filter.status ? { status: filter.status } : {}),
  };
  const query = useQuery({
    queryKey: ["node-services", nodeId, user?.id, sessionVersion, params],
    enabled: canRead,
    gcTime: 0,
    queryFn: ({ signal }) => nodesApi.services(nodeId, params, signal),
    retry: false,
  });
  return { query, filter, setFilter, canRead };
}
