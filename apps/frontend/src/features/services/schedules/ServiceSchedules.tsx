import { Link } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CalendarClock, Pencil, Plus, Trash2, Power } from "lucide-react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { schedulesApi, type ServiceSchedule } from "./schedulesApi";
import { ScheduleForm } from "./ScheduleForm";
import { useServicePermission } from "../access/ServiceAccessContext";

export function ServiceSchedules({ serviceId }: { serviceId: string }) {
  const userId = useAuthStore((state) => state.user?.id);
  const canManage = useServicePermission("service:schedules:manage");
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const tr = (key: string) => t(`services.schedules.${key}`);
  const guard = useUnsavedChanges(false);
  const query = useQuery({
    queryKey: ["service-schedules", serviceId, userId],
    queryFn: ({ signal }) => schedulesApi.list(serviceId, signal),
    retry: false,
    refetchInterval: 10000,
  });
  const [editing, setEditing] = useState<ServiceSchedule | "new" | null>(null);
  const [removing, setRemoving] = useState<ServiceSchedule | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>) {
    if (busy || !canManage) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setRemoving(null);
      await query.refetch();
    } catch (reason) {
      setError(workspaceError(reason, t));
    } finally {
      setBusy(false);
    }
  }
  const button =
    "inline-flex items-center gap-2 rounded-xl border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
  return (
    <section className="space-y-5">
      <Link
        to={`/services/${serviceId}/schedules/history`}
        className="inline-flex items-center gap-2 text-sm text-primary"
      >
        {tr("history")} ?
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarClock size={20} />
            {tr("title")}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
            {tr("description")}
          </p>
        </div>
        <button
          className={button}
          disabled={
            !canManage ||
            busy ||
            !query.data ||
            query.data.schedules.length >= query.data.limit
          }
          onClick={() =>
            canManage && guard.requestAction(() => setEditing("new"))
          }
        >
          <Plus size={17} />
          {tr("create")}
        </button>
      </header>
      <p className="text-xs text-text-secondary">{tr("toggleNote")}</p>
      {(error || query.isError) && (
        <p role="alert" className="text-red-300">
          {error || workspaceError(query.error, t)}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {editing && canManage && (
        <ScheduleForm
          key={editing === "new" ? "new" : `${editing.id}:${editing.version}`}
          serviceId={serviceId}
          previous={editing === "new" ? undefined : editing}
          rustWipeAvailable={query.data?.rustWipeAvailable}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await query.refetch();
          }}
        />
      )}
      <div className="space-y-3">
        {query.data?.schedules.map((schedule) => (
          <article
            key={schedule.id}
            className="rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <h3 className="break-words font-semibold">
                  {schedule.name}
                  <span
                    className={`ml-3 inline-block rounded-lg px-2 py-1 text-xs ${schedule.enabled ? "bg-emerald-400/10 text-emerald-300" : "bg-white/5 text-text-secondary"}`}
                  >
                    {tr(schedule.enabled ? "enabled" : "disabled")}
                  </span>
                </h3>
                <p className="text-sm">
                  {tr(`actions.${schedule.action}`)} ·{" "}
                  {tr(`cadences.${schedule.cadence}`)}
                  {schedule.time ? ` · ${schedule.time}` : ""} ·{" "}
                  {schedule.timezone}
                </p>
                {schedule.cadence === "WEEKLY" && (
                  <p className="text-xs text-text-secondary">
                    {schedule.days.map((day) => tr(`days.${day}`)).join(", ")}
                  </p>
                )}
                <p className="text-xs text-text-secondary">
                  {tr("next")}:{" "}
                  {schedule.nextRunAt
                    ? new Date(schedule.nextRunAt).toLocaleString(language, {
                        timeZone: schedule.timezone,
                      })
                    : "—"}
                </p>
                <p className="text-sm">
                  <span className="text-text-secondary">
                    {tr("lastExecution")}:{" "}
                  </span>
                  {schedule.lastRun ? (
                    <>
                      <span
                        className={
                          schedule.lastRun.status === "COMPLETED"
                            ? "text-emerald-300"
                            : schedule.lastRun.status === "RUNNING"
                              ? "text-sky-300"
                              : "text-amber-300"
                        }
                      >
                        {tr(`statuses.${schedule.lastRun.status}`)}
                      </span>
                      <span className="ml-2 text-xs text-text-secondary">
                        {new Date(
                          schedule.lastRun.finishedAt ??
                            schedule.lastRun.scheduledAt,
                        ).toLocaleString(language, {
                          timeZone: schedule.timezone,
                        })}
                      </span>
                    </>
                  ) : (
                    tr("neverExecuted")
                  )}
                </p>
                {schedule.lastRun?.errorCode && (
                  <p className="text-xs text-amber-300">
                    {workspaceError(new Error(schedule.lastRun.errorCode), t)}
                  </p>
                )}
                <Link
                  className="inline-block text-xs text-primary"
                  to={`/services/${serviceId}/schedules/history?scheduleId=${encodeURIComponent(schedule.id)}`}
                >
                  {tr("details")}
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy || !canManage}
                  className={button}
                  onClick={() =>
                    !schedule.enabled &&
                    schedule.action.startsWith("RUST_WIPE_")
                      ? guard.requestAction(() => setEditing(schedule))
                      : void run(() => schedulesApi.toggle(serviceId, schedule))
                  }
                >
                  <Power size={15} />
                  {tr(schedule.enabled ? "pause" : "enable")}
                </button>
                <button
                  disabled={busy || !canManage}
                  className={button}
                  onClick={() =>
                    guard.requestAction(() => setEditing(schedule))
                  }
                >
                  <Pencil size={15} />
                  {tr("edit")}
                </button>
                <button
                  disabled={busy || !canManage}
                  className={button}
                  aria-label={`${tr("remove")} ${schedule.name}`}
                  onClick={() => setRemoving(schedule)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {query.data && !query.data.schedules.length && (
        <p className="rounded-xl border border-border-subtle p-5 text-text-secondary">
          {tr("empty")}
        </p>
      )}
      <ConfirmDialog
        open={!!removing}
        busy={busy}
        destructive
        title={tr("remove")}
        description={tr("removeNote")}
        confirmLabel={tr("remove")}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing)
            void run(() => schedulesApi.remove(serviceId, removing));
        }}
      />
    </section>
  );
}
