import { useState } from "react";
import {
  Archive,
  ArrowUpRight,
  Check,
  CircleHelp,
  Clock,
  Layers3,
  Search,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { usePanelInstaller } from "../../hooks/usePanelInstaller";
import { filterOperations, installationStatistics } from "../../model/history";
import {
  durationLabel,
  operationTone,
  operationStatusKey,
} from "../../model/presentation";
import { PanelDeploymentCenter } from "../PanelDeploymentCenter";
import {
  UpdateFact,
  UpdateSurface,
  updateButton,
  updateControl,
} from "../UpdateSurface";
import { panelUpdatesPath } from "../../config/navigation";

export function UpdateOperationHistory() {
  const { t, i18n } = useTranslation(),
    query = usePanelInstaller();
  const permissions = useAuthStore((state) => state.user?.permissions);
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("all"),
    [days, setDays] = useState(0),
    [selected, setSelected] = useState<string>();
  const all = query.data?.operations ?? [],
    stats = installationStatistics(all);
  const rows = filterOperations(all, search, status, days);
  const current = rows.find((row) => row.id === selected) ?? rows[0];
  const metrics = [
    { icon: Layers3, key: "total", value: stats.total },
    { icon: Check, key: "verified", value: stats.verified },
    { icon: X, key: "failed", value: stats.failed },
    { icon: Clock, key: "average", value: durationLabel(stats.average) },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ icon: Icon, key, value }) => (
          <div
            key={key}
            className="flex items-center gap-3 rounded-2xl border border-border-subtle bg-surface p-4"
          >
            <span
              className={`rounded-xl p-2 ${key === "verified" ? "bg-emerald-500/10 text-emerald-400" : key === "failed" ? "bg-rose-500/10 text-rose-400" : "bg-primary/10 text-primary"}`}
            >
              <Icon size={22} />
            </span>
            <div>
              <strong className="block text-xl tabular-nums">{value}</strong>
              <p className="mt-1 text-xs text-text-secondary">
                {t(`panelUpdates.workspace.history.stats.${key}`)}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {t("panelUpdates.workspace.history.bounded")}
      </p>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <label className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-3.5 text-text-secondary"
          />
          <input
            type="search"
            className={`${updateControl} pl-10`}
            aria-label={t("panelUpdates.workspace.history.search")}
            placeholder={t("panelUpdates.workspace.history.search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <select
          className={updateControl}
          aria-label={t("panelUpdates.workspace.history.status")}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">
            {t("panelUpdates.workspace.history.allStatuses")}
          </option>
          {["PENDING", "RUNNING", "SUCCEEDED", "FAILED", "UNKNOWN"].map(
            (item) => (
              <option key={item} value={item}>
                {t(`panelUpdates.installer.status.${item}`)}
              </option>
            ),
          )}
        </select>
        <select
          className={updateControl}
          aria-label={t("panelUpdates.workspace.history.period")}
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          <option value={0}>
            {t("panelUpdates.workspace.history.allDates")}
          </option>
          {[7, 30, 90].map((day) => (
            <option key={day} value={day}>
              {t("panelUpdates.workspace.history.lastDays", { count: day })}
            </option>
          ))}
        </select>
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.reconnecting && (
        <p
          role="status"
          className="rounded-xl bg-primary/10 p-4 text-sm text-primary"
        >
          {t("panelUpdates.deployment.reconnecting")}
        </p>
      )}
      {query.isError && !query.reconnecting && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.error")}
        </p>
      )}
      {!query.isPending && !query.isError && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border-subtle p-10 text-center text-sm text-text-secondary">
          {t("panelUpdates.workspace.history.noMatches")}
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          {rows.map((row, index) => {
            const date = new Date(row.createdAt).toLocaleDateString(
              i18n.resolvedLanguage,
              { year: "numeric", month: "long", day: "numeric" },
            );
            const previous = index
              ? new Date(rows[index - 1].createdAt).toLocaleDateString(
                  i18n.resolvedLanguage,
                  { year: "numeric", month: "long", day: "numeric" },
                )
              : null;
            return (
              <div key={row.id}>
                {date !== previous && (
                  <h3 className="px-1 pb-2 pt-3 text-xs font-medium text-text-secondary">
                    {date}
                  </h3>
                )}
                <button
                  type="button"
                  aria-pressed={row.id === current?.id}
                  onClick={() => setSelected(row.id)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition hover:border-primary/40 ${row.id === current?.id ? "border-primary/50 bg-primary/10" : "border-border-subtle bg-surface"}`}
                >
                  <span
                    className={`rounded-full border p-2 ${operationTone(row)}`}
                  >
                    {row.status === "FAILED" ? (
                      <X size={17} />
                    ) : row.status === "SUCCEEDED" &&
                      (row.operation !== "INSTALL" || row.healthVerified) ? (
                      <Check size={17} />
                    ) : (
                      <CircleHelp size={17} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold">
                      {t(`panelUpdates.installer.operations.${row.operation}`)}{" "}
                      · {row.version}
                    </span>
                    <span className="mt-1 block text-xs text-text-secondary">
                      {new Date(row.createdAt).toLocaleTimeString(
                        i18n.resolvedLanguage,
                      )}{" "}
                      ·{" "}
                      {t(`panelUpdates.installer.phases.${row.phase}`, {
                        defaultValue: t("panelUpdates.deployment.pending"),
                      })}
                    </span>
                  </span>
                  <span
                    className={`max-w-32 rounded-lg border px-2 py-1 text-xs ${operationTone(row)}`}
                  >
                    {t(operationStatusKey(row))}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        {current && (
          <div className="min-w-0 space-y-4 xl:sticky xl:top-4">
            <UpdateSurface
              title={t("panelUpdates.workspace.deploymentDetails")}
              icon={Layers3}
            >
              <dl className="text-sm">
                <UpdateFact label={t("panelUpdates.deployment.operation")}>
                  <code className="break-all text-xs">{current.id}</code>
                </UpdateFact>
                <UpdateFact label={t("panelUpdates.workspace.history.created")}>
                  {new Date(current.createdAt).toLocaleString(
                    i18n.resolvedLanguage,
                  )}
                </UpdateFact>
                <UpdateFact
                  label={t("panelUpdates.workspace.history.finished")}
                >
                  {current.finishedAt
                    ? new Date(current.finishedAt).toLocaleString(
                        i18n.resolvedLanguage,
                      )
                    : "—"}
                </UpdateFact>
                {current.plan && (
                  <UpdateFact
                    label={t("panelUpdates.workspace.history.migrations")}
                  >
                    {current.plan.pendingMigrations.length}
                  </UpdateFact>
                )}
              </dl>
              <div className="flex flex-wrap gap-2">
                {current.operation === "INSTALL" && (
                  <Link
                    className={updateButton}
                    to={`${panelUpdatesPath}?operation=${current.id}`}
                  >
                    <ArrowUpRight size={15} />
                    {t("panelUpdates.workspace.history.openDeployment")}
                  </Link>
                )}
                {current.backupId && permissions?.includes("backup:read") && (
                  <Link
                    className={updateButton}
                    to="/admin/settings/system/backups"
                  >
                    <Archive size={15} />
                    {t("panelUpdates.installer.openBackups")}
                  </Link>
                )}
              </div>
              {current.operation !== "INSTALL" && (
                <p className="text-sm text-text-secondary">
                  {t(`panelUpdates.installer.phases.${current.phase}`, {
                    defaultValue: t("panelUpdates.deployment.pending"),
                  })}
                </p>
              )}
              {current.error && (
                <p role="alert" className="text-sm text-amber-300">
                  {t(`panelUpdates.installErrors.${current.error}`, {
                    defaultValue: t("panelUpdates.installErrors.UPDATE_FAILED"),
                  })}
                </p>
              )}
            </UpdateSurface>
            {current.operation === "INSTALL" && (
              <PanelDeploymentCenter
                compact
                row={current}
                reconnecting={query.reconnecting}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
