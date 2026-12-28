import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { getAgentInventory } from "../api/agentInventoryApi";
export function useAgentInventory() {
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.sessionVersion);
  const [params, setParams] = useSearchParams();
  const rawPage = params.get("page") ?? "1";
  const page = /^[1-9][0-9]{0,5}$/.test(rawPage) ? Number(rawPage) : 1;
  const search = (params.get("search") ?? "").slice(0, 120);
  const canRead = !!user?.permissions.includes("node:read");
  const [draft, setDraft] = useScopedState([user?.id, session, search], search);
  const query = useQuery({
    queryKey: [
      "agent-update-inventory",
      user?.id,
      session,
      canRead,
      page,
      search,
    ],
    queryFn: ({ signal }) => getAgentInventory(page, search, signal),
    enabled: canRead,
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
  });
  const navigate = (nextPage: number, nextSearch = search) => {
    const next = new URLSearchParams();
    if (nextPage > 1) next.set("page", String(nextPage));
    if (nextSearch.trim()) next.set("search", nextSearch.trim());
    setParams(next);
  };
  return { query, page, search, draft, setDraft, navigate };
}
