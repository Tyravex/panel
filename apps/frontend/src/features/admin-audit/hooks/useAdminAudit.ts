import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import type { AuditEntry, AuditFilters } from "@shared/types";
import { adminAuditApi } from "../api/adminAudit.api";

const filterKeys = [
  "page",
  "limit",
  "action",
  "actorId",
  "actorQuery",
  "module",
  "targetType",
  "targetId",
  "from",
  "to",
] as const;
export function useAdminAudit(sessionKey: string) {
  const [search, setSearch] = useSearchParams();
  const searchKey = search.toString();
  const filters = useMemo(() => {
    const params = new URLSearchParams(searchKey);
    return Object.fromEntries(
      filterKeys.flatMap((key) =>
        params.get(key) ? [[key, params.get(key)!]] : [],
      ),
    ) as AuditFilters;
  }, [searchKey]);
  const query = useQuery({
    queryKey: ["admin-audit", sessionKey, filters],
    queryFn: ({ signal }) => adminAuditApi.list(filters, signal),
    retry: false,
    staleTime: 10000,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const [selection, setSelection] = useState<{
    key: string;
    entry: AuditEntry;
  } | null>(null);
  const setSelected = (entry: AuditEntry | null) =>
    setSelection(entry ? { key: searchKey, entry } : null);
  const update = (next: AuditFilters) =>
    setSearch(
      Object.fromEntries(
        Object.entries(next).filter(
          ([, value]) => value !== undefined && value !== "",
        ),
      ) as Record<string, string>,
    );
  return {
    filters,
    data: query.data ?? null,
    loading: query.isFetching || query.isPending,
    error: query.isError,
    selected: selection?.key === searchKey ? selection.entry : null,
    setSelected,
    refresh: () => {
      setSelection(null);
      void query.refetch();
    },
    apply: (next: AuditFilters) => update({ ...next, page: "1" }),
    clear: () => update({}),
    goTo: (page: number) => update({ ...filters, page: String(page) }),
  };
}
