import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useCallback, useEffect, useState } from "react";
import type { AdminEgg } from "@shared/types";
import { getApiErrorMessage as roleErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { eggsApi } from "../api/eggsApi";

export const useAdminEgg = (id?: string) => {
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const [loading, setLoading] = useScopedState([id, revision], true);
  const [error, setError] = useScopedState([id, revision], "");
  const [egg, setEgg] = useScopedState<AdminEgg | null>([id], null);
  useEffect(() => {
    const controller = new AbortController();
    if (!id) {
      setLoading(false);
      return;
    }
    void eggsApi
      .get(id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setEgg(value);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(roleErrorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, revision, setEgg, setError, setLoading]);
  return { egg, error, loading, refresh };
};
