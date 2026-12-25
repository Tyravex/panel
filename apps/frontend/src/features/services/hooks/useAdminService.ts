import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useCallback, useEffect, useState } from "react";
import { adminServicesApi, type AdminService } from "../api/adminServicesApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export const useAdminService = (id?: string) => {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const [loading, setLoading] = useScopedState([id, revision], true);
  const [service, setService] = useScopedState<AdminService | null>(
    [id, revision],
    null,
  );
  const [error, setError] = useScopedState([id, revision], "");
  useEffect(() => {
    const controller = new AbortController();

    if (!id) {
      setLoading(false);
      return;
    }
    void adminServicesApi
      .get(id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setService(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(getApiErrorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, revision, setError, setLoading, setService]);
  return { service, loading, error, refresh };
};
