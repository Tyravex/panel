import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AlertManagementState } from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { alertManagementApi } from "../api/alertManagement.api";
export function AlertIncidentHistory({
  value,
  canManage,
  onChange,
}: {
  value: AlertManagementState | undefined;
  canManage: boolean;
  onChange: () => void;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState(false),
    [filter, setFilter] = useState("all");
  async function acknowledge(id: string, active: boolean, version: number) {
    setBusy(id);
    setError(false);
    try {
      await alertManagementApi.acknowledge(id, active, version);
      onChange();
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  }
  const time = (date: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(date));
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-sm">{tr("incidentHistory")}</h3>
      <p className="text-xs text-text-secondary">
        {tr("historyLimit", { count: value?.historyLimit ?? 50 })}
      </p>
      <select
        aria-label={tr("state")}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        className={formStyles.input}
      >
        {["all", "active", "acknowledged", "resolved"].map((id) => (
          <option key={id} value={id}>
            {tr(id)}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="text-xs text-status-danger">
          {tr("changedOrForbidden")}
        </p>
      )}
      {value?.incidents
        .filter(
          (item) =>
            filter === "all" ||
            (filter === "active"
              ? item.active
              : filter === "acknowledged"
                ? !!item.acknowledgedAt
                : !item.active),
        )
        .map((item) => (
          <article
            key={item.id}
            className="space-y-2 rounded-xl border border-border-subtle p-3 text-xs"
          >
            <header className="flex flex-wrap justify-between gap-2">
              <strong>
                {item.resourceName}{" "}
                <span className="font-mono font-normal text-text-secondary">
                  · {item.resourceId}
                </span>
              </strong>
              <span
                className={
                  item.active ? "text-status-warning" : "text-status-success"
                }
              >
                {tr(
                  !item.active
                    ? "resolved"
                    : item.acknowledgedAt
                      ? "acknowledged"
                      : "active",
                )}
              </span>
            </header>
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-text-secondary">
              <div>
                <dt className="inline">{tr("firstObserved")}: </dt>
                <dd className="inline">{time(item.openedAt)}</dd>
              </div>
              <div>
                <dt className="inline">{tr("lastObserved")}: </dt>
                <dd className="inline">{time(item.lastObservedAt)}</dd>
              </div>
              <div>
                <dt className="inline">{tr("observations")}: </dt>
                <dd className="inline">{item.occurrenceCount}</dd>
              </div>
            </dl>
            {item.acknowledgedAt && (
              <p>
                {tr("acknowledgedBy", {
                  id: item.acknowledgedById ?? "—",
                  time: time(item.acknowledgedAt),
                })}
              </p>
            )}
            {item.acknowledgementNote && <p>{item.acknowledgementNote}</p>}
            {item.active && canManage && (
              <button
                type="button"
                disabled={!!busy}
                className={formStyles.secondary}
                onClick={() =>
                  void acknowledge(
                    item.id,
                    !item.acknowledgedAt,
                    item.acknowledgementVersion,
                  )
                }
              >
                {tr(
                  item.acknowledgedAt
                    ? "releaseAcknowledgement"
                    : "acknowledge",
                )}
              </button>
            )}
          </article>
        ))}
      {value && !value.incidents.length && (
        <p className="text-xs text-text-secondary">{tr("noIncidents")}</p>
      )}
    </section>
  );
}
