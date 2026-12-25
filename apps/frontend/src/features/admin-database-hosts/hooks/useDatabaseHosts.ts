import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ServiceDatabaseHostSummary } from "@shared/types";
import { adminDatabaseHostsApi } from "../api/adminDatabaseHostsApi";
import { databaseHostErrorKey } from "../model/host-error";
export type HostConnectionCheck = { state: "passed" | "failed"; at: string };
export function useDatabaseHosts() {
  const { t } = useTranslation();
  const [hosts, setHosts] = useState<ServiceDatabaseHostSummary[]>([]);
  const [loading, setLoading] = useState(true),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [busyId, setBusy] = useState<string>(),
    [checks, setChecks] = useState<Record<string, HostConnectionCheck>>({});
  const [testingId, setTesting] = useState<string>();
  const mounted = useRef(false),
    lock = useRef(false),
    request = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    await adminDatabaseHostsApi
      .list(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && mounted.current) {
          setHosts(result.hosts);
          setReady(result.state === "ready");
          setError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted && mounted.current) {
          setHosts([]);
          setReady(false);
          setError(t(databaseHostErrorKey(error)));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && mounted.current) setLoading(false);
      });
  }, [t]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, [refresh]);
  const reload = () => {
    setLoading(true);
    void refresh();
  };
  const operate = async (id: string, kind: "test" | "remove") => {
    if (lock.current) return;
    lock.current = true;
    setBusy(id);
    setTesting(kind === "test" ? id : undefined);
    setError("");
    try {
      if (kind === "test") {
        await adminDatabaseHostsApi.test(id);
        if (mounted.current)
          setChecks((previous) => ({
            ...previous,
            [id]: { state: "passed", at: new Date().toISOString() },
          }));
      } else {
        await adminDatabaseHostsApi.remove(id);
        if (mounted.current) await refresh();
      }
    } catch (error) {
      if (mounted.current) {
        if (kind === "test")
          setChecks((previous) => ({
            ...previous,
            [id]: { state: "failed", at: new Date().toISOString() },
          }));
        else setError(t(databaseHostErrorKey(error)));
      }
    } finally {
      lock.current = false;
      if (mounted.current) {
        setBusy(undefined);
        setTesting(undefined);
      }
    }
  };
  return {
    hosts,
    ready,
    loading,
    error,
    busyId,
    testingId,
    checks,
    reload,
    operate,
  };
}
