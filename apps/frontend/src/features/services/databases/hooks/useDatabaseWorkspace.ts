import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DatabaseWorkspace } from "@shared/types";
import { api } from "@/shared/api/client";
import { serviceDatabaseErrorKey } from "../database-error";

/** Slow idle polling avoids provider/version probes for every open database page. */
export function useDatabaseWorkspace(base: string) {
  const { t } = useTranslation();
  const [view, setView] = useState<DatabaseWorkspace>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false),
    generation = useRef(0),
    locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | undefined>(undefined);
  const load = useCallback(
    async function refresh() {
      const request = ++generation.current;
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      try {
        const response = await api.get<DatabaseWorkspace>(base, {
          signal: abort.signal,
        });
        if (!mounted.current || request !== generation.current) return;
        setView(response.data);
        setError("");
        const active = response.data.operations.some((operation) =>
          ["QUEUED", "RUNNING"].includes(operation.status),
        );
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void refresh(), active ? 3000 : 30000);
      } catch (error) {
        if (
          !mounted.current ||
          abort.signal.aborted ||
          request !== generation.current
        )
          return;
        setView(undefined);
        setError(t(serviceDatabaseErrorKey(error)));
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void refresh(), 30000);
      }
    },
    [base, t],
  );
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      controller.current?.abort();
      clearTimeout(timer.current);
    };
  }, [load]);
  const action = async (run: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    clearTimeout(timer.current);
    controller.current?.abort();
    const request = ++generation.current;
    try {
      await run();
      if (mounted.current && request === generation.current) await load();
    } catch (error) {
      if (mounted.current && request === generation.current) {
        setError(t(serviceDatabaseErrorKey(error)));
        await load();
        if (mounted.current) setError(t(serviceDatabaseErrorKey(error)));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { view, busy, error, setError, action };
}
