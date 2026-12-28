import { useRequestScope } from "@/shared/lib/state/useRequestScope";
import { useScopedState } from "@/shared/lib/state/useScopedState";

import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Activity, RefreshCw } from "lucide-react";
import type {
  ServiceOperationsView,
  ServiceRestartPolicy,
} from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { serviceDate } from "@/entities/service/lib/serviceFormatting";

const fieldClass =
  "mt-1 w-full rounded-lg border border-border-subtle bg-background px-3 py-2";
export function ServiceOperationsPanel({
  id,
  admin = false,
}: {
  id: string;
  admin?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const actor = useAuthStore((s) => s.user?.id);
  const sessionVersion = useAuthStore((s) => s.sessionVersion);

  const scope = `${actor}:${sessionVersion}:${id}:${admin}`;
  const [cursor, setCursor] = useScopedState<string | null>([scope], null);
  const [previousCursors, setPreviousCursors] = useScopedState<
    (string | null)[]
  >([scope], []);
  const [policy, setPolicy] = useScopedState<ServiceRestartPolicy | null>(
    [scope],
    null,
  );
  const [busy, setBusy] = useScopedState([scope], false);
  const [error, setError] = useScopedState([scope], "");
  const activeScope = useRequestScope(scope);
  const endpoint = `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/operations`;
  const query = useQuery({
    queryKey: ["service-operations", actor, sessionVersion, id, admin, cursor],
    enabled: !!actor,
    queryFn: async ({ signal }) =>
      (
        await api.get<ServiceOperationsView>(endpoint, {
          signal,
          params: cursor ? { cursor } : {},
        })
      ).data,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: cursor ? false : 30000,
  });

  const current = policy ?? query.data?.policy;
  const save = async () => {
    if (!current || !query.data?.canManage) return;
    const requestScope = scope;
    setBusy(true);
    setError("");
    try {
      await api.patch(endpoint + "/restart-policy", {
        enabled: current.enabled,
        maxAttempts: current.maxAttempts,
        initialDelaySeconds: current.initialDelaySeconds,
        maxDelaySeconds: current.maxDelaySeconds,
        resetAfterSeconds: current.resetAfterSeconds,
        expectedVersion: current.version,
      });
      if (activeScope.current !== requestScope) return;
      setPolicy(null);
      await query.refetch();
    } catch (e) {
      if (activeScope.current === requestScope) setError(workspaceError(e, t));
    } finally {
      if (activeScope.current === requestScope) setBusy(false);
    }
  };
  return (
    <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Activity size={18} />
          {t("services.operations.title")}
        </h2>
        <button
          type="button"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label={t("common.refresh")}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {(query.isError || error) && (
        <p role="alert" className="text-status-danger">
          {error || t("services.operations.loadFailed")}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.data && !query.data.available && (
        <p
          role="status"
          className="rounded-xl bg-status-warning/10 p-4 text-status-warning"
        >
          {t("services.operations.migrationRequired")}
        </p>
      )}
      {query.data?.available && current && (
        <>
          {!query.data.agentReady && (
            <p
              role="status"
              className="rounded-xl bg-status-warning/10 p-4 text-status-warning"
            >
              {t("services.operations.agentUnavailable")}
            </p>
          )}
          <p className="text-sm text-text-secondary">
            {t("services.operations.help")}
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={current.enabled}
              disabled={
                busy ||
                !query.data.canManage ||
                (!query.data.agentReady && !current.enabled)
              }
              onChange={(e) =>
                setPolicy({ ...current, enabled: e.target.checked })
              }
            />
            {t("services.operations.enabled")}
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["maxAttempts", 1, 10],
                ["initialDelaySeconds", 5, 300],
                ["maxDelaySeconds", 5, 3600],
                ["resetAfterSeconds", 60, 86400],
              ] as const
            ).map(([key, min, max]) => (
              <label key={key} className="text-sm">
                {t(`services.operations.${key}`)}
                <input
                  type="number"
                  min={min}
                  max={max}
                  className={fieldClass}
                  value={current[key]}
                  disabled={busy || !query.data?.canManage}
                  onChange={(e) =>
                    setPolicy({ ...current, [key]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-text-secondary">
              {t("services.operations.desiredState")}:{" "}
              {t(`services.operations.state.${current.desiredState}`)}
            </span>
            {query.data.canManage && (
              <button
                type="button"
                className="rounded-lg bg-primary px-4 py-2 disabled:opacity-40"
                disabled={busy || !policy}
                onClick={save}
              >
                {t("common.save")}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle">
                  <th className="py-3">{t("services.operations.event")}</th>
                  <th>{t("services.operations.time")}</th>
                  <th>{t("services.operations.exitCode")}</th>
                  <th>{t("services.operations.attempt")}</th>
                </tr>
              </thead>
              <tbody>
                {query.data.events.map((e) => (
                  <tr key={e.id} className="border-b border-border-subtle/50">
                    <td className="py-3">
                      <span
                        className={
                          [
                            "CRASHED",
                            "OOM_KILLED",
                            "START_FAILED",
                            "RESTART_EXHAUSTED",
                          ].includes(e.kind)
                            ? "text-status-danger"
                            : "text-text-primary"
                        }
                      >
                        {t(`services.operations.kind.${e.kind}`)}
                      </span>
                      {e.code && (
                        <div className="text-xs text-text-secondary">
                          {t(`services.operations.code.${e.code}`)}
                        </div>
                      )}
                    </td>
                    <td>{serviceDate(e.occurredAt, language)}</td>
                    <td>{e.exitCode ?? "—"}</td>
                    <td>{e.attempt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!query.data.events.length && (
              <p className="py-4 text-text-secondary">
                {t("services.operations.noEvents")}
              </p>
            )}
          </div>
          <div className="flex justify-between gap-3 text-sm">
            <button
              type="button"
              disabled={!previousCursors.length || query.isFetching}
              className="text-primary disabled:opacity-40"
              onClick={() => {
                const previous = [...previousCursors];
                setCursor(previous.pop() ?? null);
                setPreviousCursors(previous);
              }}
            >
              {t("services.operations.newer")}
            </button>
            <button
              type="button"
              disabled={!query.data.nextCursor || query.isFetching}
              className="text-primary disabled:opacity-40"
              onClick={() => {
                setPreviousCursors([...previousCursors, cursor]);
                setCursor(query.data!.nextCursor);
              }}
            >
              {t("services.operations.older")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
