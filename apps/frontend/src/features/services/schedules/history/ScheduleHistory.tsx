import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { schedulesApi } from "../schedulesApi";
import { workspaceError } from "@/entities/service/lib/workspaceError";

export function ScheduleHistory({ serviceId }: { serviceId: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const tr = (key: string) => t(`services.schedules.${key}`);
  const userId = useAuthStore((state) => state.user?.id);
  const [params, setParams] = useSearchParams();
  const [previous, setPrevious] = useState<string[]>([]);
  const filters = Object.fromEntries(
    ["status", "action", "cursor", "scheduleId"].flatMap((key) =>
      params.get(key) ? [[key, params.get(key)!]] : [],
    ),
  );
  const query = useQuery({
    queryKey: ["schedule-history", serviceId, userId, filters],
    queryFn: ({ signal }) => schedulesApi.history(serviceId, filters, signal),
    retry: false,
    refetchInterval: params.has("cursor") ? false : 10000,
  });
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.delete("cursor");
    if (value) next.set(key, value);
    else next.delete(key);
    setPrevious([]);
    setParams(next);
  };
  const button =
    "rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40";
  return (
    <div className="space-y-5">
      <Link
        to={`/services/${serviceId}?section=schedules`}
        className="text-primary"
      >
        ← {tr("title")}
      </Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">{tr("history")}</h1>
        <p className="text-sm text-text-secondary">{tr("historyNote")}</p>
      </header>
      <div className="flex flex-wrap gap-4 rounded-2xl border border-border-subtle bg-surface p-4">
        <label className="space-y-2">
          <span className="block text-sm">{tr("action")}</span>
          <select
            className={`${button} bg-surface`}
            value={filters.action ?? ""}
            onChange={(event) => update("action", event.target.value)}
          >
            <option value="">{tr("allActions")}</option>
            {[
              "RESTART",
              "STOP",
              "BACKUP",
              "RUST_WIPE_MAP",
              "RUST_WIPE_ALL",
            ].map((action) => (
              <option key={action} value={action}>
                {tr(`actions.${action}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-2">
          <span className="block text-sm">{tr("result")}</span>
          <select
            className={`${button} bg-surface`}
            value={filters.status ?? ""}
            onChange={(event) => update("status", event.target.value)}
          >
            <option value="">{tr("allResults")}</option>
            {["COMPLETED", "FAILED", "SKIPPED", "RUNNING", "UNKNOWN"].map(
              (status) => (
                <option key={status} value={status}>
                  {tr(`statuses.${status}`)}
                </option>
              ),
            )}
          </select>
        </label>
        {filters.scheduleId && (
          <button className={button} onClick={() => update("scheduleId", "")}>
            {tr("showAllRules")}
          </button>
        )}
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-red-300">
          {workspaceError(query.error, t)}
        </p>
      )}
      <div className="space-y-3">
        {query.data?.runs.map((run) => (
          <article
            key={run.id}
            className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  {run.schedule?.name ?? tr(`actions.${run.action}`)}
                </h2>
                <p className="mt-1 text-sm text-text-secondary">
                  {tr(`actions.${run.action}`)} · {tr("scheduled")}:{" "}
                  {new Date(run.scheduledAt).toLocaleString(language)}
                </p>
              </div>
              <span
                className={`rounded-lg px-3 py-1 text-sm ${run.status === "COMPLETED" ? "bg-emerald-400/10 text-emerald-300" : run.status === "RUNNING" ? "bg-sky-400/10 text-sky-300" : "bg-amber-400/10 text-amber-300"}`}
              >
                {tr(`statuses.${run.status}`)}
              </span>
            </div>
            {run.errorCode && (
              <p className="text-sm text-amber-300">
                {workspaceError(new Error(run.errorCode), t)}
              </p>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-primary">
                {tr("details")}
              </summary>
              <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-text-secondary">{tr("phase")}</dt>
                  <dd>{tr(`phases.${run.phase}`)}</dd>
                </div>
                <div>
                  <dt className="text-text-secondary">{tr("finished")}</dt>
                  <dd>
                    {run.finishedAt
                      ? new Date(run.finishedAt).toLocaleString(language)
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">{tr("executionId")}</dt>
                  <dd className="break-all font-mono">{run.id}</dd>
                </div>
                {run.jobId && (
                  <div>
                    <dt className="text-text-secondary">{tr("jobId")}</dt>
                    <dd className="break-all font-mono">{run.jobId}</dd>
                  </div>
                )}
                {run.backupId && (
                  <div>
                    <dt className="text-text-secondary">{tr("backupId")}</dt>
                    <dd className="break-all font-mono">{run.backupId}</dd>
                  </div>
                )}
              </dl>
            </details>
          </article>
        ))}
      </div>
      {query.data && !query.data.runs.length && (
        <p className="rounded-xl border border-border-subtle p-5 text-text-secondary">
          {tr("noHistory")}
        </p>
      )}
      {filters.cursor && (
        <button className={button} onClick={() => update("cursor", "")}>
          {tr("firstPage")}
        </button>
      )}
      <div className="flex justify-between gap-3">
        <button
          className={button}
          disabled={!previous.length || query.isFetching}
          onClick={() => {
            const cursor = previous[previous.length - 1];
            const next = new URLSearchParams(params);
            if (cursor) next.set("cursor", cursor);
            else next.delete("cursor");
            setPrevious((value) => value.slice(0, -1));
            setParams(next);
          }}
        >
          {tr("newer")}
        </button>
        <button
          className={button}
          disabled={!query.data?.nextCursor || query.isFetching}
          onClick={() => {
            if (!query.data?.nextCursor) return;
            setPrevious((value) => [...value, params.get("cursor") ?? ""]);
            const next = new URLSearchParams(params);
            next.set("cursor", query.data.nextCursor);
            setParams(next);
          }}
        >
          {tr("older")}
        </button>
      </div>
    </div>
  );
}
