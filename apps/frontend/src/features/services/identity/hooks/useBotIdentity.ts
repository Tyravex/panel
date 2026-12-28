import { useBlobUrl } from "./useBlobUrl";
import { useServicePermission } from "../../access/ServiceAccessContext";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BotIdentityMetadata } from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  defaultBotIdentitySelection,
  useBotIdentitySelection,
} from "../model/botIdentitySelection.store";
import {
  botIdentityDeadline,
  botIdentityPollInterval,
  identityRequestUnavailable,
  visibleBotIdentity,
} from "./botIdentityQueryPolicy";

export function useBotIdentity(id: string, enabled = true) {
  const allowed = useServicePermission("service:appearance:view");
  const userId = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const selection = useBotIdentitySelection((state) =>
    userId
      ? (state.byAccount[userId]?.[id] ?? defaultBotIdentitySelection)
      : defaultBotIdentitySelection,
  );
  const params = {
    source: selection.source,
    ...(selection.key ? { key: selection.key } : {}),
  };
  const key = [
    "bot-identity",
    userId,
    session,
    id,
    selection.source,
    selection.key ?? "",
  ];
  const client = useQueryClient();
  const load = async (refresh = false, signal?: AbortSignal) =>
    (
      await api.get<BotIdentityMetadata>(
        `/services/${encodeURIComponent(id)}/bot-identity`,
        { signal, params: { ...params, ...(refresh ? { refresh: "1" } : {}) } },
      )
    ).data;
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => load(false, signal),
    enabled: enabled && !!userId && allowed,
    retry: false,
    staleTime: 5 * 60_000,
    gcTime: 0,
    refetchInterval: (query) =>
      botIdentityPollInterval(query.state.data, query.state.error),
    refetchIntervalInBackground: false,
  });
  const [clock, setClock] = useState(Date.now);
  const deadline = botIdentityDeadline(query.data, query.dataUpdatedAt);
  useEffect(() => {
    const remaining = deadline - Date.now();
    if (!deadline || remaining <= 0) return;
    const timer = setTimeout(() => setClock(Date.now()), remaining);
    return () => clearTimeout(timer);
  }, [deadline]);
  return {
    ...query,
    data: allowed
      ? visibleBotIdentity(
          query.data,
          query.error,
          query.dataUpdatedAt,
          Math.max(clock, query.dataUpdatedAt, query.errorUpdatedAt),
        )
      : undefined,
    selection,
    params,
    refresh: () =>
      !allowed
        ? Promise.reject(new Error("SERVICE_PERMISSION_REQUIRED"))
        : client.fetchQuery({
            queryKey: key,
            queryFn: ({ signal }) => load(true, signal),
            staleTime: 0,
          }),
  };
}

export function useBotAvatar(id: string, enabled = true) {
  const allowed = useServicePermission("service:appearance:view");
  const identity = useBotIdentity(id, enabled);
  const userId = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const query = useQuery({
    queryKey: [
      "bot-avatar",
      userId,
      session,
      id,
      identity.selection.source,
      identity.selection.key ?? "",
      identity.data?.avatarVersion,
    ],
    enabled: allowed && enabled && !!userId && !!identity.data?.avatarVersion,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (
        await api.get<Blob>(
          `/services/${encodeURIComponent(id)}/bot-identity/avatar`,
          { signal, params: identity.params, responseType: "blob" },
        )
      ).data,
  });
  const url = useBlobUrl(
    allowed &&
      enabled &&
      identity.data?.avatarVersion &&
      !identityRequestUnavailable(query.error)
      ? query.data
      : undefined,
  );
  return {
    ...identity,
    url,
  };
}
