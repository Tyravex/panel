import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  defaultServiceOrganization,
  type ServiceOrganizationData,
  type ServiceOrganizationSnapshot,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { serviceOrganizationApi } from "../api/serviceOrganization.api";

export function useServiceOrganization(userId?: number) {
  const session = useAuthStore((state) => state.sessionVersion);
  const queryKey = ["service-organization", userId, session] as const;
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => serviceOrganizationApi.get(signal),
    enabled: userId !== undefined,
    staleTime: 30000,
    retry: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<"saveFailed" | "conflict" | null>(null);
  const [undo, setUndo] = useState<ServiceOrganizationData | null>(null);
  const inFlight = useRef(false);
  const current = () => {
    const actor = useAuthStore.getState();
    return actor.user?.id === userId && actor.sessionVersion === session;
  };
  const save = async (data: ServiceOrganizationData, undoable = true) => {
    const previous = client.getQueryData<ServiceOrganizationSnapshot>(queryKey);
    if (!previous || inFlight.current || !current()) return false;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await client.cancelQueries({ queryKey });
      // Cancellation yields to other work; never save the previous account's layout after a session change.
      if (!current()) return false;
      client.setQueryData(queryKey, { ...previous, data });
      const saved = await serviceOrganizationApi.save({
        revision: previous.revision,
        data,
      });
      client.setQueryData(queryKey, saved);
      if (current()) setUndo(undoable ? previous.data : null);
      return true;
    } catch (reason) {
      client.setQueryData(queryKey, previous);
      if (current()) {
        const conflict =
          isAxiosError(reason) &&
          [403, 409].includes(reason.response?.status ?? 0);
        setError(conflict ? "conflict" : "saveFailed");
        if (conflict) {
          setUndo(null);
          await query.refetch();
        }
      }
      return false;
    } finally {
      inFlight.current = false;
      if (current()) setSaving(false);
    }
  };
  return {
    query,
    data: query.data?.data ?? defaultServiceOrganization().data,
    saving,
    error,
    save,
    undo: undo ? () => save(undo, false) : undefined,
  };
}
